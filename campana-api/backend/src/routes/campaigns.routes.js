const express = require("express");
const router = express.Router();
const db = require("../db/connection");

// Crear Campaña
router.post("/campaigns", async (req, res) => {
  try {
    const { name, rate_limit_per_minute } = req.body || {};
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "El campo 'nombre' es obligatorio." });
    }

    const rate = Number(rate_limit_per_minute);
    if (!Number.isFinite(rate) || rate <= 0) {
      return res
        .status(400)
        .json({ error: "El campo 'rate_limit_per_minute' debe ser > 0." });
    }

    // Insertar
    const [result] = await db.query(
      "INSERT INTO campaigns (name, rate_limit_per_minute, status) VALUES (?, ?, 'draft')",
      [name.trim(), rate]
    );

    const [rows] = await db.query("SELECT * FROM campaigns WHERE id = ?", [
      result.insertId,
    ]);

    return res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Error interno del servidor." });
  }
});

module.exports = router;


// Cargar contactos
router.post("/campaigns/:id/contacts", async (req, res) => {
  try {
    const campaignId = Number(req.params.id);
    const contacts = req.body?.contacts;

    if (!Number.isFinite(campaignId) || campaignId <= 0) {
      return res.status(400).json({ error: "El id de campaña no es válido." });
    }

    if (!Array.isArray(contacts) || contacts.length === 0) {
      return res.status(400).json({
        error: "Debes enviar un array 'contacts' con al menos 1 contacto.",
      });
    }

    // Validar que la campaña exista y que no esté corriendo
    const [campaignRows] = await db.query(
      "SELECT id, status FROM campaigns WHERE id = ?",
      [campaignId]
    );

    if (campaignRows.length === 0) {
      return res.status(404).json({ error: "La campaña no existe." });
    }

    if (campaignRows[0].status === "running") {
      return res.status(409).json({
        error: "No puedes cargar contactos cuando la campaña está en running.",
      });
    }

    // Insertar en conjunto contactos
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      let added = 0;
      let skipped = 0;

      for (const c of contacts) {
        const name = (c?.name || "").trim();
        const phone = (c?.phone || "").trim();

        if (!name || !phone) {
          skipped++;
          continue;
        }

        // Insertar contacto
        const [contactResult] = await conn.query(
          "INSERT INTO contacts (name, phone) VALUES (?, ?)",
          [name, phone]
        );

        const contactId = contactResult.insertId;

        try {
          await conn.query(
            "INSERT INTO campaign_contacts (campaign_id, contact_id, status) VALUES (?, ?, 'pending')",
            [campaignId, contactId]
          );
          added++;
        } catch (e) {
          skipped++;
        }
      }

      await conn.commit();
      return res.status(201).json({ added, skipped });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Error interno del servidor." });
  }
});

router.post("/campaigns/:id/start", async (req, res) => {
  try {
    const campaignId = Number(req.params.id);
    if (!Number.isFinite(campaignId) || campaignId <= 0) {
      return res.status(400).json({ error: "El id de campaña no es válido." });
    }

    const [rows] = await db.query(
      "SELECT id, status FROM campaigns WHERE id = ?",
      [campaignId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "La campaña no existe." });
    }

    const status = rows[0].status;

    if (status === "finished") {
      return res.status(409).json({ error: "La campaña ya está finished." });
    }

    if (status === "running") {
      return res.status(409).json({ error: "La campaña ya está running." });
    }

    await db.query("UPDATE campaigns SET status='running' WHERE id=?", [
      campaignId,
    ]);

    const [updated] = await db.query("SELECT * FROM campaigns WHERE id=?", [
      campaignId,
    ]);

    return res.status(200).json(updated[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Error interno del servidor." });
  }
});


router.post("/campaigns/:id/pause", async (req, res) => {
  try {
    const campaignId = Number(req.params.id);
    if (!Number.isFinite(campaignId) || campaignId <= 0) {
      return res.status(400).json({ error: "El id de campaña no es válido." });
    }

    const [rows] = await db.query(
      "SELECT id, status FROM campaigns WHERE id = ?",
      [campaignId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "La campaña no existe." });
    }

    if (rows[0].status !== "running") {
      return res.status(409).json({
        error: "Solo puedes pausar una campaña que esté en running.",
      });
    }

    await db.query("UPDATE campaigns SET status='paused' WHERE id=?", [
      campaignId,
    ]);

    const [updated] = await db.query("SELECT * FROM campaigns WHERE id=?", [
      campaignId,
    ]);

    return res.status(200).json(updated[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Error interno del servidor." });
  }
});


router.post("/campaigns/:id/resume", async (req, res) => {
  try {
    const campaignId = Number(req.params.id);
    if (!Number.isFinite(campaignId) || campaignId <= 0) {
      return res.status(400).json({ error: "El id de campaña no es válido." });
    }

    const [rows] = await db.query(
      "SELECT id, status FROM campaigns WHERE id = ?",
      [campaignId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "La campaña no existe." });
    }

    if (rows[0].status !== "paused") {
      return res.status(409).json({
        error: "Solo puedes reanudar una campaña que esté en paused.",
      });
    }

    await db.query("UPDATE campaigns SET status='running' WHERE id=?", [
      campaignId,
    ]);

    const [updated] = await db.query("SELECT * FROM campaigns WHERE id=?", [
      campaignId,
    ]);

    return res.status(200).json(updated[0]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Error interno del servidor." });
  }
});

router.get("/campaigns/:id/progress", async (req, res) => {
  try {
    const campaignId = Number(req.params.id);
    if (!Number.isFinite(campaignId) || campaignId <= 0) {
      return res.status(400).json({ error: "El id de campaña no es válido." });
    }

    const [campaignRows] = await db.query(
      "SELECT id, status FROM campaigns WHERE id=?",
      [campaignId]
    );

    if (campaignRows.length === 0) {
      return res.status(404).json({ error: "La campaña no existe." });
    }

    const [rows] = await db.query(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END) AS sent,
        SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed
       FROM campaign_contacts
       WHERE campaign_id = ?`,
      [campaignId]
    );

    const total = Number(rows[0].total) || 0;
    const pending = Number(rows[0].pending) || 0;
    const sent = Number(rows[0].sent) || 0;
    const failed = Number(rows[0].failed) || 0;

    const completed = sent + failed;
    const percent = total === 0 ? 0 : Math.round((completed * 10000) / total) / 100; // 2 decimales

    return res.status(200).json({
      campaign_id: campaignId,
      status: campaignRows[0].status,
      total,
      pending,
      sent,
      failed,
      percent_completed: percent,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Error interno del servidor." });
  }
});

// Listar Campañas
router.get("/campaigns", async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, name, status, rate_limit_per_minute, created_at FROM campaigns ORDER BY id DESC"
    );
    return res.status(200).json(rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Error interno del servidor." });
  }
});

// Listar Contactos
router.get("/campaigns/:id/contacts", async (req, res) => {
  try {
    const campaignId = Number(req.params.id);
    if (!Number.isFinite(campaignId) || campaignId <= 0) {
      return res.status(400).json({ error: "El id de campaña no es válido." });
    }

    const [c] = await db.query("SELECT id FROM campaigns WHERE id=?", [campaignId]);
    if (c.length === 0) return res.status(404).json({ error: "La campaña no existe." });

    const [rows] = await db.query(
      `SELECT 
         cc.id AS campaign_contact_id,
         cc.status,
         cc.sent_at,
         cc.last_error,
         ct.id AS contact_id,
         ct.name,
         ct.phone
       FROM campaign_contacts cc
       JOIN contacts ct ON ct.id = cc.contact_id
       WHERE cc.campaign_id=?
       ORDER BY cc.id DESC`,
      [campaignId]
    );

    return res.status(200).json(rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Error interno del servidor." });
  }
});
