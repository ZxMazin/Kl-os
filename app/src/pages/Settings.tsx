import { useRef, useState } from 'react';
import type { Store } from '../lib/hooks';
import { exportAll, importAll, resetAll, saveSettings, todayKey } from '../lib/db';
import { notifPermission, notifSupported, requestNotifPermission, syncReminderConfig, systemNotify } from '../lib/notify';
import { useInstall } from '../lib/install';

export function InstallCard() {
  const inst = useInstall();
  if (inst.installed)
    return (
      <div className="card">
        <h2>📲 Application</h2>
        <p className="muted" style={{ margin: 0 }}>Kléos est installée sur cet appareil. ✓</p>
      </div>
    );
  return (
    <div className="card">
      <h2>📲 Installer l’application</h2>
      <p className="muted">Kléos s’installe comme une vraie app sur ordinateur (fenêtre à part, icône dans le Dock ou la barre des tâches) et sur téléphone, et fonctionne hors ligne.</p>
      {inst.canPrompt ? (
        <button className="btn primary" onClick={() => inst.prompt()}>Installer Kléos</button>
      ) : inst.platform === 'ios' ? (
        <p style={{ fontWeight: 700 }}>Sur iPhone/iPad : touche <strong>Partager</strong> (carré avec flèche) puis <strong>« Sur l’écran d’accueil »</strong>.</p>
      ) : inst.platform === 'mac-safari' ? (
        <p style={{ fontWeight: 700 }}>Dans Safari sur Mac : menu <strong>Fichier → Ajouter au Dock</strong>.</p>
      ) : (
        <p style={{ fontWeight: 700 }}>
          Dans Chrome ou Edge : icône <strong>Installer</strong> (⊕) à droite de la barre d’adresse, ou menu ⋮ → <strong>Installer Kléos</strong> / <strong>Applications → Installer ce site en tant qu’application</strong>.
        </p>
      )}
    </div>
  );
}

export function SettingsPage({ store }: { store: Store }) {
  const s = store.settings;
  const [msg, setMsg] = useState<string | null>(null);
  const [perm, setPerm] = useState(notifPermission());
  const file = useRef<HTMLInputElement>(null);

  const save = async (next: typeof s) => {
    await saveSettings(next);
    await syncReminderConfig(next);
  };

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
        <p>Objectifs, notifications, application et sauvegarde.</p>
      </div>
      <div className="card">
        <h2>🎯 Objectifs</h2>
        <div className="form-grid">
          <label className="field">Objectif quotidien (minutes)
            <input type="number" min={5} max={120} value={s.dailyGoalMin} onChange={(e) => save({ ...s, dailyGoalMin: Math.max(5, Number(e.target.value) || 15) })} />
          </label>
          <label className="field">Nouvelles cartes par jour
            <input type="number" min={0} max={50} value={s.newCardsPerDay} onChange={(e) => save({ ...s, newCardsPerDay: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
          <label className="field">Durée des drills (secondes)
            <input type="number" min={30} max={300} step={15} value={s.drillSeconds} onChange={(e) => save({ ...s, drillSeconds: Math.max(30, Number(e.target.value) || 60) })} />
          </label>
          <label className="field">Sens des cartes
            <select value={s.cardDirection} onChange={(e) => save({ ...s, cardDirection: e.target.value as 'fr-de' | 'de-fr' })}>
              <option value="fr-de">français → allemand</option>
              <option value="de-fr">allemand → français</option>
            </select>
          </label>
        </div>
        <label className="switch">
          <span>🔊 Effets sonores</span>
          <input type="checkbox" checked={s.sfx} onChange={(e) => save({ ...s, sfx: e.target.checked })} />
        </label>
      </div>

      <div className="card">
        <h2>🔔 Notifications</h2>
        <p className="muted">Rappel quotidien si ton objectif n’est pas atteint, annonces de l’admin, niveau validé, dépassement au classement.</p>
        {!notifSupported() ? (
          <div className="info-box">Ce navigateur ne gère pas les notifications. Sur iPhone, installe d’abord Kléos sur l’écran d’accueil (iOS 16.4 ou plus).</div>
        ) : (
          <>
            <label className="switch">
              <span>Rappel quotidien</span>
              <input
                type="checkbox"
                checked={s.reminders && perm === 'granted'}
                onChange={async (e) => {
                  if (e.target.checked) {
                    const ok = await requestNotifPermission();
                    setPerm(notifPermission());
                    if (!ok) {
                      setMsg('Notifications refusées : autorise-les pour ce site dans les réglages du navigateur.');
                      return;
                    }
                  }
                  save({ ...s, reminders: e.target.checked });
                }}
              />
            </label>
            <label className="field" style={{ maxWidth: 260 }}>Heure du rappel
              <select value={s.reminderHour} onChange={(e) => save({ ...s, reminderHour: Number(e.target.value) })}>
                {Array.from({ length: 16 }, (_, i) => i + 7).map((h) => <option key={h} value={h}>{h}:00</option>)}
              </select>
            </label>
            <div className="ex-actions">
              <button className="btn small" disabled={perm !== 'granted'} onClick={() => systemNotify('Kléos', 'Les notifications fonctionnent ✓', '#/')}>Tester</button>
            </div>
            <p className="muted" style={{ fontSize: '0.85rem', margin: '8px 0 0' }}>
              Les rappels s’affichent quand Kléos est ouverte ou installée. Sur Chrome/Edge avec l’app installée, un rappel peut aussi arriver en arrière-plan.
            </p>
          </>
        )}
      </div>

      <InstallCard />

      <div className="card">
        <h2>💾 Sauvegarde</h2>
        <p className="muted">Avec un compte, ta progression est synchronisée automatiquement. Tu peux aussi l’exporter dans un fichier.</p>
        <div className="row">
          <button className="btn primary" onClick={doExport}>Exporter (.json)</button>
          <button className="btn" onClick={() => file.current?.click()}>Importer…</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </div>
      </div>

      <div className="card">
        <h2>Tout effacer</h2>
        <p className="muted">Supprime la progression de cet appareil. Avec un compte, la copie en ligne sera écrasée à la prochaine synchronisation.</p>
        <button className="btn danger" onClick={() => confirm('Effacer toute la progression de cet appareil ? Cette action est définitive.') && resetAll()}>
          Effacer ma progression
        </button>
      </div>
      {msg && <div className="info-box" style={{ marginTop: 14 }}>{msg}</div>}
      <p className="muted" style={{ fontSize: '0.85rem', textAlign: 'center', marginTop: 20 }}>Kléos 1.0</p>
    </div>
  );
}
