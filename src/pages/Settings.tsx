import { useRef, useState } from 'react';
import type { Store } from '../lib/hooks';
import { exportAll, importAll, resetAll, saveSettings, todayKey } from '../lib/db';

export function SettingsPage({ store }: { store: Store }) {
  const s = store.settings;
  const [msg, setMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const doExport = async () => {
    const json = await exportAll();
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kleos-sauvegarde-${todayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setMsg('Sauvegarde téléchargée.');
  };

  const doImport = async (f: File) => {
    try {
      const text = await f.text();
      if (!confirm('Remplacer toute ta progression actuelle par ce fichier ?')) return;
      await importAll(text);
      setMsg('Progression importée.');
    } catch (e) {
      setMsg(`Import impossible : ${(e as Error).message}`);
    }
  };

  return (
    <div>
      <div className="page-head">
        <h1>Réglages</h1>
        <p>Ta progression est enregistrée dans ce navigateur, sur cet appareil.</p>
      </div>
      <div className="card">
        <h2>Objectifs</h2>
        <div className="form-grid">
          <label className="field">Objectif quotidien (minutes)
            <input type="number" min={5} max={120} value={s.dailyGoalMin}
              onChange={(e) => saveSettings({ ...s, dailyGoalMin: Math.max(5, Number(e.target.value) || 15) })} />
          </label>
          <label className="field">Nouvelles cartes par jour
            <input type="number" min={0} max={50} value={s.newCardsPerDay}
              onChange={(e) => saveSettings({ ...s, newCardsPerDay: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
          <label className="field">Durée des drills (secondes)
            <input type="number" min={30} max={300} step={15} value={s.drillSeconds}
              onChange={(e) => saveSettings({ ...s, drillSeconds: Math.max(30, Number(e.target.value) || 60) })} />
          </label>
          <label className="field">Sens des cartes
            <select value={s.cardDirection} onChange={(e) => saveSettings({ ...s, cardDirection: e.target.value as 'fr-de' | 'de-fr' })}>
              <option value="fr-de">français → allemand</option>
              <option value="de-fr">allemand → français</option>
            </select>
          </label>
        </div>
      </div>

      <div className="card">
        <h2>Sauvegarde</h2>
        <p className="muted">
          Exporte ta progression pour la garder en sécurité ou la transférer sur un autre appareil (ordinateur ↔ téléphone).
        </p>
        <div className="row">
          <button className="btn primary" onClick={doExport}>Exporter (.json)</button>
          <button className="btn" onClick={() => file.current?.click()}>Importer…</button>
          <input ref={file} type="file" accept="application/json,.json" hidden
            onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </div>
        {msg && <p style={{ marginTop: 10 }}>{msg}</p>}
      </div>

      <div className="card">
        <h2>Tout effacer</h2>
        <p className="muted">Supprime réponses, scores, cartes, mots personnels et réglages. Exporte d’abord si tu veux les garder.</p>
        <button className="btn danger" onClick={() => confirm('Effacer toute la progression ? Cette action est définitive.') && resetAll()}>
          Effacer ma progression
        </button>
      </div>
      <p className="muted" style={{ fontSize: '0.85rem', textAlign: 'center' }}>Kléos 0.1 — contenu dans src/content (JSON)</p>
    </div>
  );
}
