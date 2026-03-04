const db = require("../db/connection");

function floorToMinute(date) {
  const d = new Date(date);
  d.setSeconds(0, 0);
  return d;
}

async function processCampaign(campaignId) {
  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    const [cRows] = await conn.query(
      "SELECT id, status, rate_limit_per_minute, window_start, attempts_in_window FROM campaigns WHERE id=? FOR UPDATE",
      [campaignId]
    );

    if (cRows.length === 0) {
      await conn.rollback();
      return;
    }

    const campaign = cRows[0];

    if (campaign.status !== "running") {
      await conn.rollback();
      return;
    }

    const now = new Date();
    const currentWindow = floorToMinute(now);

    const dbWindow = campaign.window_start ? new Date(campaign.window_start) : null;

    if (!dbWindow || floorToMinute(dbWindow).getTime() !== currentWindow.getTime()) {
      await conn.query(
        "UPDATE campaigns SET window_start=?, attempts_in_window=0 WHERE id=?",
        [currentWindow, campaignId]
      );
      campaign.attempts_in_window = 0;
    }

    const limit = Number(campaign.rate_limit_per_minute) || 0;
    const used = Number(campaign.attempts_in_window) || 0;
    const remaining = Math.max(0, limit - used);

    if (remaining === 0) {
      await conn.commit();
      return;
    }

    const [pendingRows] = await conn.query(
      `SELECT id
       FROM campaign_contacts
       WHERE campaign_id=? AND status='pending'
       ORDER BY id ASC
       LIMIT ?`,
      [campaignId, remaining]
    );

    if (pendingRows.length === 0) {
      await conn.query("UPDATE campaigns SET status='finished' WHERE id=?", [campaignId]);
      await conn.commit();
      return;
    }

    let processed = 0;

    for (const row of pendingRows) {
      const fail = Math.random() < 0.1;

      if (fail) {
        await conn.query(
          `UPDATE campaign_contacts
           SET status='failed', last_error=?, sent_at=NULL
           WHERE id=? AND status='pending'`,
          ["Simulated error: delivery failed", row.id]
        );
      } else {
        await conn.query(
          `UPDATE campaign_contacts
           SET status='sent', last_error=NULL, sent_at=NOW()
           WHERE id=? AND status='pending'`,
          [row.id]
        );
      }

      processed++;
    }

    await conn.query(
      "UPDATE campaigns SET attempts_in_window = attempts_in_window + ? WHERE id=?",
      [processed, campaignId]
    );

    const [stillPending] = await conn.query(
      `SELECT COUNT(*) AS pending
       FROM campaign_contacts
       WHERE campaign_id=? AND status='pending'`,
      [campaignId]
    );

    if (Number(stillPending[0].pending) === 0) {
      await conn.query("UPDATE campaigns SET status='finished' WHERE id=?", [campaignId]);
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    console.error("[worker] processCampaign error:", err);
  } finally {
    conn.release();
  }
}

function startCampaignWorker() {
  console.log("[worker] iniciado: tick cada 10s (respeta rate/min)");

  setInterval(async () => {
    try {
      const [campaigns] = await db.query(
        "SELECT id FROM campaigns WHERE status='running'"
      );

      for (const c of campaigns) {
        await processCampaign(c.id);
      }
    } catch (err) {
      console.error("[worker] tick error:", err);
    }
  }, 10_000);
}

module.exports = { startCampaignWorker };