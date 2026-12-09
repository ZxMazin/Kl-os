import { useRef, useState } from 'react';
import type { Store } from '../lib/hooks';
import { exportAll, importAll, resetAll, saveSettings, todayKey } from '../lib/db';
import { notifPermission, notifSupported, requestNotifPermission, syncReminderConfig, systemNotify } from '../lib/notify';
import { useInstall } from '../lib/install';
import { lang, setLang, tFr as t } from '../lib/i18n';
import { subjectId } from '../lib/subject';

export function InstallCard() {
  const inst = useInstall();
  if (inst.installed)
    return (
      <div className="card">
        <h2>{t('Application', 'App')}</h2>
        <p className="muted" style={{ margin: 0 }}>{t('Kléos est installée sur cet appareil.', 'Kléos ist auf diesem Gerät installiert.')} ✓</p>
      </div>
    );
  return (
    <div className="card">
      <h2>{t('Installer l’application', 'App installieren')}</h2>
      <p className="muted">{t('Kléos s’installe comme une vraie app sur ordinateur (fenêtre à part, icône dans le Dock ou la barre des tâches) et sur téléphone, et fonctionne hors ligne.', 'Kléos lässt sich wie eine echte App auf dem Computer (eigenes Fenster, Symbol im Dock oder in der Taskleiste) und auf dem Handy installieren und funktioniert offline.')}</p>
      {inst.canPrompt ? (
        <button className="btn primary" onClick={() => inst.prompt()}>{t('Installer Kléos', 'Kléos installieren')}</button>
      ) : inst.platform === 'ios' ? (
        <p style={{ fontWeight: 700 }}>{t('Sur iPhone/iPad : touche', 'Auf iPhone/iPad: Tippe auf')} <strong>{t('Partager', 'Teilen')}</strong> {t('(carré avec flèche) puis', '(Quadrat mit Pfeil) und dann')} <strong>{t('« Sur l’écran d’accueil »', '„Zum Home-Bildschirm“')}</strong>.</p>
      ) : inst.platform === 'mac-safari' ? (
        <p style={{ fontWeight: 700 }}>{t('Dans Safari sur Mac : menu', 'In Safari auf dem Mac: Menü')} <strong>{t('Fichier → Ajouter au Dock', 'Ablage → Zum Dock hinzufügen')}</strong>.</p>
      ) : (
        <p style={{ fontWeight: 700 }}>
          {t('Dans Chrome ou Edge : icône', 'In Chrome oder Edge: Symbol')} <strong>{t('Installer', 'Installieren')}</strong> {t('(⊕) à droite de la barre d’adresse, ou menu ⋮ →', '(⊕) rechts in der Adressleiste oder Menü ⋮ →')} <strong>{t('Installer Kléos', 'Kléos installieren')}</strong> / <strong>{t('Applications → Installer ce site en tant qu’application', 'Apps → Diese Website als App installieren')}</strong>.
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
    setMsg(t('Sauvegarde téléchargée.', 'Sicherung heruntergeladen.'));
  };

  const doImport = async (f: File) => {
    try {
      const text = await f.text();
      if (!confirm(t('Remplacer toute ta progression actuelle par ce fichier ?', 'Deinen ganzen aktuellen Fortschritt durch diese Datei ersetzen?'))) return;
      await importAll(text);
      setMsg(t('Progression importée.', 'Fortschritt importiert.'));
    } catch (e) {
      setMsg(`${t('Import impossible', 'Import fehlgeschlagen')}: ${(e as Error).message}`);
    }
  };

  return (
    <div>
      <div className="page-head">
        <h1>{t('Réglages', 'Einstellungen')}</h1>
        <p>{t('Langue, objectifs, notifications, application et sauvegarde.', 'Sprache, Ziele, Benachrichtigungen, App und Sicherung.')}</p>
      </div>
      {subjectId() !== 'fr' && (
        <div className="card">
          <h2>{t('Langue de l’interface', 'Sprache')}</h2>
          <p className="muted">
            {subjectId() === 'de'
              ? t('Par défaut, l’interface, les explications et les corrections sont en allemand. Les réglages restent en français, les traductions du vocabulaire aussi.')
              : t('Par défaut, l’interface est en anglais. Les explications de grammaire, les réglages et les traductions du vocabulaire restent en français.')}
          </p>
          <div className="row">
            {subjectId() === 'de' ? (
              <button className={`btn ${lang() === 'de' ? 'primary' : ''}`} aria-pressed={lang() === 'de'} onClick={() => lang() !== 'de' && setLang('de')}>Deutsch</button>
            ) : (
              <button className={`btn ${lang() === 'en' ? 'primary' : ''}`} aria-pressed={lang() === 'en'} onClick={() => lang() !== 'en' && setLang('en')}>English</button>
            )}
            <button className={`btn ${lang() === 'fr' ? 'primary' : ''}`} aria-pressed={lang() === 'fr'} onClick={() => lang() !== 'fr' && setLang('fr')}>Français</button>
          </div>
        </div>
      )}
      <div className="card">
        <h2>{t('Objectifs', 'Ziele')}</h2>
        <div className="form-grid">
          <label className="field">{t('Objectif quotidien (minutes)', 'Tagesziel (Minuten)')}
            <input type="number" min={5} max={120} value={s.dailyGoalMin} onChange={(e) => save({ ...s, dailyGoalMin: Math.max(5, Number(e.target.value) || 15) })} />
          </label>
          <label className="field">{t('Nouvelles cartes par jour', 'Neue Karten pro Tag')}
            <input type="number" min={0} max={50} value={s.newCardsPerDay} onChange={(e) => save({ ...s, newCardsPerDay: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
          <label className="field">{t('Durée des drills (secondes)', 'Dauer der Drills (Sekunden)')}
            <input type="number" min={30} max={300} step={15} value={s.drillSeconds} onChange={(e) => save({ ...s, drillSeconds: Math.max(30, Number(e.target.value) || 60) })} />
          </label>
          <label className="field">{t('Sens des cartes', 'Richtung der Karten')}
            <select value={s.cardDirection} onChange={(e) => save({ ...s, cardDirection: e.target.value as 'fr-de' | 'de-fr' })}>
              <option value="fr-de">{t('français → allemand', 'Französisch → Deutsch')}</option>
              <option value="de-fr">{t('allemand → français', 'Deutsch → Französisch')}</option>
            </select>
          </label>
        </div>
        <label className="switch">
          <span>{t('Effets sonores', 'Soundeffekte')}</span>
          <input type="checkbox" checked={s.sfx} onChange={(e) => save({ ...s, sfx: e.target.checked })} />
        </label>
        <label className="switch">
          <span>
            {t('« Devine d’abord » avant les nouvelles règles', '„Rate zuerst“ vor neuen Regeln')}
            <small className="muted" style={{ display: 'block', fontWeight: 600 }}>{t('Deux questions sans note avant la théorie : chercher avant d’apprendre aide à retenir.', 'Zwei Fragen ohne Note vor der Theorie: Wer zuerst rät, merkt sich mehr.')}</small>
          </span>
          <input type="checkbox" checked={s.pretest !== false} onChange={(e) => save({ ...s, pretest: e.target.checked })} />
        </label>
      </div>

      <div className="card">
        <h2>{t('Notifications', 'Benachrichtigungen')}</h2>
        <p className="muted">{t('Rappel quotidien si ton objectif n’est pas atteint, annonces de l’admin, niveau validé, dépassement au classement.', 'Tägliche Erinnerung, wenn dein Ziel nicht erreicht ist, Mitteilungen des Admins, geschaffte Niveaus, Überholungen in der Rangliste.')}</p>
        {!notifSupported() ? (
          <div className="info-box">{t('Ce navigateur ne gère pas les notifications. Sur iPhone, installe d’abord Kléos sur l’écran d’accueil (iOS 16.4 ou plus).', 'Dieser Browser unterstützt keine Benachrichtigungen. Auf dem iPhone installiere Kléos zuerst auf dem Home-Bildschirm (iOS 16.4 oder neuer).')}</div>
        ) : (
          <>
            <label className="switch">
              <span>{t('Rappel quotidien', 'Tägliche Erinnerung')}</span>
              <input
                type="checkbox"
                checked={s.reminders && perm === 'granted'}
                onChange={async (e) => {
                  if (e.target.checked) {
                    const ok = await requestNotifPermission();
                    setPerm(notifPermission());
                    if (!ok) {
                      setMsg(t('Notifications refusées : autorise-les pour ce site dans les réglages du navigateur.', 'Benachrichtigungen abgelehnt: Erlaube sie für diese Seite in den Browser-Einstellungen.'));
                      return;
                    }
                  }
                  save({ ...s, reminders: e.target.checked });
                }}
              />
            </label>
            <label className="field" style={{ maxWidth: 260 }}>{t('Heure du rappel', 'Uhrzeit der Erinnerung')}
              <select value={s.reminderHour} onChange={(e) => save({ ...s, reminderHour: Number(e.target.value) })}>
                {Array.from({ length: 16 }, (_, i) => i + 7).map((h) => <option key={h} value={h}>{h}:00</option>)}
              </select>
            </label>
            <div className="ex-actions">
              <button className="btn small" disabled={perm !== 'granted'} onClick={() => systemNotify('Kléos', t('Les notifications fonctionnent ✓', 'Benachrichtigungen funktionieren ✓'), '#/')}>{t('Tester', 'Testen')}</button>
            </div>
            <p className="muted" style={{ fontSize: '0.85rem', margin: '8px 0 0' }}>
              {t('Les rappels s’affichent quand Kléos est ouverte ou installée. Sur Chrome/Edge avec l’app installée, un rappel peut aussi arriver en arrière-plan.', 'Erinnerungen erscheinen, wenn Kléos geöffnet oder installiert ist. In Chrome/Edge mit installierter App kann eine Erinnerung auch im Hintergrund kommen.')}
            </p>
          </>
        )}
      </div>

      <InstallCard />

      <div className="card">
        <h2>{t('Sauvegarde', 'Sicherung')}</h2>
        <p className="muted">{t('Avec un compte, ta progression est synchronisée automatiquement. Tu peux aussi l’exporter dans un fichier.', 'Mit einem Konto wird dein Fortschritt automatisch synchronisiert. Du kannst ihn auch in eine Datei exportieren.')}</p>
        <div className="row">
          <button className="btn primary" onClick={doExport}>{t('Exporter (.json)', 'Exportieren (.json)')}</button>
          <button className="btn" onClick={() => file.current?.click()}>{t('Importer…', 'Importieren …')}</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </div>
      </div>

      <div className="card">
        <h2>{t('Tout effacer', 'Alles löschen')}</h2>
        <p className="muted">{t('Supprime la progression de cet appareil. Avec un compte, la copie en ligne sera écrasée à la prochaine synchronisation.', 'Löscht den Fortschritt auf diesem Gerät. Mit einem Konto wird die Online-Kopie bei der nächsten Synchronisierung überschrieben.')}</p>
        <button className="btn danger" onClick={() => confirm(t('Effacer toute la progression de cet appareil ? Cette action est définitive.', 'Den ganzen Fortschritt auf diesem Gerät löschen? Das kann nicht rückgängig gemacht werden.')) && resetAll()}>
          {t('Effacer ma progression', 'Fortschritt löschen')}
        </button>
      </div>
      {msg && <div className="info-box" style={{ marginTop: 14 }}>{msg}</div>}
      <p className="muted" style={{ fontSize: '0.85rem', textAlign: 'center', marginTop: 20 }}>Kléos 1.0</p>
    </div>
  );
}
