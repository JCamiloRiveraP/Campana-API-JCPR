import { useEffect, useMemo, useState } from "react";
import "./App.css";
import {
  addContacts,
  createCampaign,
  getCampaignContacts,
  getProgress,
  listCampaigns,
  pauseCampaign,
  resumeCampaign,
  startCampaign,
} from "./api";

function statusDot(status) {
  if (status === "running") return "bien";
  if (status === "paused") return "advertencia";
  if (status === "finished") return "bien";
  return "";
}

function statusLabel(status) {
  if (status === "draft") return "Borrador";
  if (status === "running") return "En ejecución";
  if (status === "paused") return "Pausada";
  if (status === "finished") return "Finalizada";
  return "-";
}

// Validaciones
function isValidName(name) {
  return typeof name === "string" && name.trim().length >= 2;
}
function isValidRate(rate) {
  const n = Number(rate);
  return Number.isFinite(n) && n >= 1 && n <= 10000;
}
function normalizePhone(input) {
  return String(input || "").replace(/\D/g, "");
}
function isValidPhone(phone) {
  const cleaned = normalizePhone(phone);
  return cleaned.length >= 7;
}

export default function App() {
  // Crear campaña
  const [campName, setCampName] = useState("");
  const [campRate, setCampRate] = useState(2);

  // Campañas
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const selectedIdNum = useMemo(
    () => Number(selectedCampaignId),
    [selectedCampaignId]
  );

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => String(c.id) === String(selectedCampaignId)),
    [campaigns, selectedCampaignId]
  );

  // Progreso
  const [progress, setProgress] = useState(null);
  const [autoRefreshMs, setAutoRefreshMs] = useState(5000);

  // Mensajes
  const [toast, setToast] = useState(null);

  // Contactos a cargar
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactsList, setContactsList] = useState([]);

  // Ver contactos campaña
  const [showContacts, setShowContacts] = useState(false);
  const [contactsInCampaign, setContactsInCampaign] = useState([]);
  const [filterStatus, setFilterStatus] = useState("all");

  function showToastMsg(type, text) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  }

  function showError(err) {
    const msg = err?.data?.error || err.message || "Error";
    showToastMsg("error", `${msg} (status ${err.status || "?"})`);
  }

  async function loadCampaigns(keepSelected = true) {
    const data = await listCampaigns();
    setCampaigns(data);

    if (!keepSelected || !selectedCampaignId) {
      if (data.length > 0) setSelectedCampaignId(String(data[0].id));
      return;
    }

    const exists = data.some(
      (c) => String(c.id) === String(selectedCampaignId)
    );
    if (!exists && data.length > 0) setSelectedCampaignId(String(data[0].id));
  }

  async function refreshProgress() {
    if (!Number.isFinite(selectedIdNum) || selectedIdNum <= 0) return;
    const data = await getProgress(selectedIdNum);
    setProgress(data);
  }

  async function loadContactsForCampaign() {
    if (!Number.isFinite(selectedIdNum) || selectedIdNum <= 0) return;
    const data = await getCampaignContacts(selectedIdNum);
    setContactsInCampaign(data);
  }

  async function refreshAll() {
    if (!Number.isFinite(selectedIdNum) || selectedIdNum <= 0) {
      showToastMsg("advertencia", "Selecciona una campaña.");
      return;
    }
    try {
      await Promise.all([
        refreshProgress(),
        loadCampaigns(true),
        showContacts ? loadContactsForCampaign() : Promise.resolve(),
      ]);
      showToastMsg("bien", "Actualizado ✅");
    } catch (err) {
      showError(err);
    }
  }

  async function onCreateCampaign() {
    if (!isValidName(campName)) {
      showToastMsg("advertencia", "El nombre debe tener al menos 2 caracteres.");
      return;
    }
    if (!isValidRate(campRate)) {
      showToastMsg("advertencia", "El rate debe ser un número >= 1.");
      return;
    }

    try {
      const data = await createCampaign({
        name: campName.trim(),
        rate_limit_per_minute: Number(campRate),
      });
      showToastMsg("bien", `Campaña creada (id ${data.id})`);
      setCampName("");
      setCampRate(2);

      await loadCampaigns(false);
      setSelectedCampaignId(String(data.id));
      setProgress(null);
    } catch (err) {
      showError(err);
    }
  }

  async function runAction(fn, label) {
    if (!Number.isFinite(selectedIdNum) || selectedIdNum <= 0) {
      showToastMsg("advertencia", "Selecciona una campaña.");
      return;
    }
    try {
      await fn(selectedIdNum);
      showToastMsg("bien", `${label} OK`);
      await refreshAll();
    } catch (err) {
      showError(err);
    }
  }

  // Cargar Contactos
  function addOneContact() {
    const name = contactName.trim();
    const phone = normalizePhone(contactPhone);

    if (!isValidName(name)) {
      showToastMsg("advertencia", "Nombre inválido (mínimo 2 caracteres).");
      return;
    }
    if (!isValidPhone(phone)) {
      showToastMsg("advertencia", "Teléfono inválido (mínimo 7 dígitos).");
      return;
    }

    const exists = contactsList.some((c) => c.phone === phone);
    if (exists) {
      showToastMsg("advertencia", "Ese teléfono ya está en la lista.");
      return;
    }

    setContactsList((prev) => [...prev, { name, phone }]);
    setContactName("");
    setContactPhone("");
  }

  function removeContact(index) {
    setContactsList((prev) => prev.filter((_, i) => i !== index));
  }

  async function uploadContactsList() {
    if (!Number.isFinite(selectedIdNum) || selectedIdNum <= 0) {
      showToastMsg("advertencia", "Selecciona una campaña.");
      return;
    }
    if (selectedCampaign?.status === "running") {
      showToastMsg(
        "advertencia",
        "No puedes cargar contactos mientras la campaña está en ejecución."
      );
      return;
    }
    if (selectedCampaign?.status === "finished") {
      showToastMsg("advertencia", "La campaña está finalizada. No puedes cargar contactos.");
      return;
    }
    if (contactsList.length === 0) {
      showToastMsg("advertencia", "Agrega al menos 1 contacto antes de cargar.");
      return;
    }

    try {
      const data = await addContacts(selectedIdNum, contactsList);
      showToastMsg("bien", `Cargados. added=${data.added}, skipped=${data.skipped}`);
      setContactsList([]);
      await refreshAll();
    } catch (err) {
      showError(err);
    }
  }

  // Inicial
  useEffect(() => {
    (async () => {
      try {
        await loadCampaigns(false);
      } catch (err) {
        showError(err);
      }
    })();
  }, []);

  // Cambia campaña
  useEffect(() => {
    (async () => {
      try {
        await refreshProgress();
        if (showContacts) await loadContactsForCampaign();
      } catch (err) {
      }
    })();
  }, [selectedCampaignId]);


  // Auto refresh
  useEffect(() => {
    if (!autoRefreshMs || autoRefreshMs <= 0) return;
    const t = setInterval(() => {
      refreshProgress().catch(() => {});
    }, autoRefreshMs);
    return () => clearInterval(t);
  }, [autoRefreshMs, selectedCampaignId]);


  // Estado botones
  const canStart =
    selectedCampaign?.status === "draft" || selectedCampaign?.status === "paused";
  const canPause = selectedCampaign?.status === "running";
  const canResume = selectedCampaign?.status === "paused";
 
  const isFinished = selectedCampaign?.status === "finished";

  const percent = progress?.percent_completed ?? 0;

  function onPhoneChange(e) {
    setContactPhone(normalizePhone(e.target.value));
  }
  function onPhoneKeyDown(e) {
    const allowedKeys = [
      "Backspace",
      "Delete",
      "ArrowLeft",
      "ArrowRight",
      "Home",
      "End",
      "Tab",
    ];

    if (e.ctrlKey || e.metaKey) return;
    if (allowedKeys.includes(e.key)) return;

    if (!/^\d$/.test(e.key)) {
      e.preventDefault();
    }
  }
  function onPhonePaste(e) {
    e.preventDefault();
    const text = e.clipboardData.getData("text");
    setContactPhone(normalizePhone(text));
  }

  return (
    <div className="container">
      <div className="header">
        <div>
          <h1>Administración Campañas</h1>
          <div className="sub">Prueba Camilo Rivera </div>
        </div>

        {selectedCampaign && (
          <div className="badge">
            <span className={`dot ${statusDot(selectedCampaign.status)}`} />
            <b>{selectedCampaign.name}</b>
            <span style={{ color: "var(--muted)" }}>•</span>
            <span>{statusLabel(selectedCampaign.status)}</span>
          </div>
        )}
      </div>

      {toast && (
        <div className="toast">
          <span className={`dot ${toast.type}`} />
          <div>{toast.text}</div>
        </div>
      )}

      <div className="grid">
        {/* Crear campaña */}
        <div className="card">
          <h2>Crear campaña</h2>

          <label>Nombre</label>
          <input
            value={campName}
            onChange={(e) => setCampName(e.target.value)}
            placeholder="Nombre Campaña"
          />

          <label>Rate limit por minuto</label>
          <input
            type="number"
            min={1}
            value={campRate}
            onChange={(e) => setCampRate(e.target.value)}
          />

          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary" onClick={onCreateCampaign}>
              Crear
            </button>
            <button
              className="btn"
              onClick={() => {
                setCampName("");
                setCampRate(2);
              }}
            >
              Limpiar
            </button>
          </div>
        </div>

        {/* Control y progreso */}
        <div className="card">
          <h2>Control y progreso</h2>

          <label>Selecciona una campaña</label>
          <div className="row">
            <select
              value={selectedCampaignId}
              onChange={(e) => setSelectedCampaignId(e.target.value)}
              style={{ flex: 1, minWidth: 260 }}
            >
              {campaigns.length === 0 ? (
                <option value="">No hay campañas</option>
              ) : (
                campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.id} • {c.name} • {statusLabel(c.status)}
                  </option>
                ))
              )}
            </select>

            <button className="btn" onClick={() => loadCampaigns(true)}>
              Refrescar lista
            </button>
          </div>

          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" onClick={refreshAll}>
              Actualizar datos
            </button>

            {!isFinished && (
              <>
                <button
                  className="btn primary"
                  disabled={!canStart}
                  onClick={() => runAction(startCampaign, "Start")}
                >
                  Comenzar
                </button>

                <button
                  className="btn"
                  disabled={!canPause}
                  onClick={() => runAction(pauseCampaign, "Pause")}
                >
                  Pausar
                </button>

                <button
                  className="btn"
                  disabled={!canResume}
                  onClick={() => runAction(resumeCampaign, "Resume")}
                >
                  Resumen
                </button>
              </>
            )}

            <div style={{ marginLeft: "auto", minWidth: 240 }}>
              <select
                value={autoRefreshMs}
                onChange={(e) => setAutoRefreshMs(Number(e.target.value))}
              >
                <option value={0}>Auto-refrescar: No</option>
                <option value={3000}>Auto-refrescar: Cada 3s</option>
                <option value={5000}>Auto-refrescar: Cada 5s</option>
                <option value={10000}>Auto-refrescar: Cada 10s</option>
              </select>
            </div>
          </div>

          <div className="barwrap">
            <div className="sub" style={{ margin: 0 }}>
              Progreso: <b>{percent}%</b>
              {progress?.status && (
                <>
                  <span style={{ color: "var(--muted)" }}> • </span>
                  Estado: <b>{statusLabel(progress.status)}</b>
                </>
              )}
            </div>

            <div className="bar" style={{ marginTop: 10 }}>
              <div
                className="fill"
                style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
              />
            </div>

            <div className="stats">
              <div className="stat">
                <div className="k">Total</div>
                <div className="v">{progress?.total ?? "-"}</div>
              </div>
              <div className="stat">
                <div className="k">Pendientes</div>
                <div className="v">{progress?.pending ?? "-"}</div>
              </div>
              <div className="stat">
                <div className="k">Enviados</div>
                <div className="v">{progress?.sent ?? "-"}</div>
              </div>
              <div className="stat">
                <div className="k">Fallidos</div>
                <div className="v">{progress?.failed ?? "-"}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Cargar contactos */}
      <div className="card footerCard">
        <h2>Cargar contactos</h2>

        {isFinished ? (
          <div style={{ marginTop: 10, color: "var(--muted)" }}>
            Esta campaña está <b>finalizada</b>. No se pueden agregar contactos.
          </div>
        ) : (
          <>
            <div className="row" style={{ marginTop: 12 }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <label>Nombre</label>
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Nombre de contacto"
                />
              </div>

              <div style={{ flex: 1, minWidth: 220 }}>
                <label>Teléfono</label>
                <input
                  value={contactPhone}
                  onChange={onPhoneChange}
                  onKeyDown={onPhoneKeyDown}
                  onPaste={onPhonePaste}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={15}
                  placeholder="Teléfono de contacto"
                />
              </div>

              <div style={{ minWidth: 160, alignSelf: "end" }}>
                <button
                  className="btn primary"
                  onClick={addOneContact}
                  style={{ width: "100%" }}
                >
                  Agregar
                </button>
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <label>Lista a cargar ({contactsList.length})</label>

              <div className="table">
                <div className="thead">
                  <div>Nombre</div>
                  <div>Teléfono</div>
                  <div className="right">Acción</div>
                </div>

                <div style={{ maxHeight: 220, overflow: "auto" }}>
                  {contactsList.length === 0 ? (
                    <div style={{ padding: 12, color: "var(--muted)" }}>
                      Aún no has agregado contactos.
                    </div>
                  ) : (
                    contactsList.map((c, idx) => (
                      <div className="trow" key={`${c.phone}-${idx}`}>
                        <div
                          style={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {c.name}
                        </div>
                        <div
                          style={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {c.phone}
                        </div>
                        <div className="right">
                          <button className="btn" onClick={() => removeContact(idx)}>
                            Eliminar
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn primary" onClick={uploadContactsList}>
                  Cargar a campaña
                </button>
                <button className="btn" onClick={() => setContactsList([])}>
                  Vaciar lista
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Ver contactos campaña */}
      <div className="card footerCard">
        <h2>Contactos en la campaña</h2>

        <div className="row" style={{ marginTop: 12 }}>
          <button
            className="btn primary"
            onClick={async () => {
              setShowContacts(true);
              try {
                await loadContactsForCampaign();
                showToastMsg("bien", "Contactos cargados ✅");
              } catch (err) {
                showError(err);
              }
            }}
          >
            Ver contactos
          </button>

          <button
            className="btn"
            onClick={() => {
              setShowContacts(false);
              setContactsInCampaign([]);
            }}
          >
            Ocultar
          </button>

          <div style={{ marginLeft: "auto", minWidth: 220 }}>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="all">Filtrar: Todos</option>
              <option value="pending">Filtrar: Pendientes</option>
              <option value="sent">Filtrar: Enviados</option>
              <option value="failed">Filtrar: Fallidos</option>
            </select>
          </div>

          <button className="btn" onClick={loadContactsForCampaign}>
            Refrescar contactos
          </button>
        </div>

        {showContacts && (
          <div className="table" style={{ marginTop: 12 }}>
            <div className="thead" style={{ gridTemplateColumns: "1.2fr 1fr 120px" }}>
              <div>Nombre</div>
              <div>Teléfono</div>
              <div className="right">Estado</div>
            </div>

            <div style={{ maxHeight: 260, overflow: "auto" }}>
              {contactsInCampaign
                .filter((c) => (filterStatus === "all" ? true : c.status === filterStatus))
                .map((c) => (
                  <div
                    key={c.campaign_contact_id}
                    className="trow"
                    style={{ gridTemplateColumns: "1.2fr 1fr 120px" }}
                  >
                    <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {c.name}
                    </div>
                    <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {c.phone}
                    </div>
                    <div className="right">{c.status}</div>
                  </div>
                ))}

              {contactsInCampaign.length === 0 && (
                <div style={{ padding: 12, color: "var(--muted)" }}>
                  No hay contactos en esta campaña.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}