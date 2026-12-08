import { msg, useTr, tr } from '../i18n/appText';
import { appDate } from '../i18n/dates';
import { useEffect, useState } from 'react';
import type { MapRepository, VersionMeta } from '../storage/repository';
import { Dialog } from '../ui/Dialog';
import { useEditor } from './store';

const fmt = (iso: string) => appDate(iso, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function VersionsDialog({
  repo,
  onClose,
  onSaveVersion,
}: {
  repo: MapRepository;
  onClose: () => void;
  onSaveVersion: (label: string) => Promise<boolean>;
}) {
  const t = useTr();
  const doc = useEditor((s) => s.doc)!;
  const [versions, setVersions] = useState<VersionMeta[] | null>(null);
  const [label, setLabel] = useState('');
  const [confirming, setConfirming] = useState<VersionMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () =>
    repo
      .listVersions(doc.id)
      .then(setVersions, () => setError(tr('Version history couldn’t be loaded. Please try again.')));
  useEffect(() => {
    void refresh();
  }, [doc.id]);

  const restore = async (v: VersionMeta) => {
    const s = useEditor.getState();
    try {
      const old = await repo.getVersion(v.id);
      if (!old) throw new Error();
      // Keep the current state first, so restoring never destroys newer work.
      await repo.saveVersion({ ...s.doc!, revision: s.revision }, 'before-restore');
      s.replaceDoc({ ...old, id: s.doc!.id, revision: s.revision }, { keepHistory: true });
      s.notify({
        tone: 'success',
        message: tr('Restored the version from {when}. Your previous version was kept in history.', {
          when: fmt(v.createdAt),
        }),
      });
      onClose();
    } catch {
      setError(tr('That version couldn’t be restored. Nothing was changed.'));
    }
  };

  return (
    <Dialog title={t('Version history')} onClose={onClose} wide>
      <form
        className="inline-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await onSaveVersion(label.trim() || msg('Saved version'))) {
            setLabel('');
            void refresh();
          }
        }}
      >
        <input
          placeholder={t('Name this version (optional), e.g. “Before restriping”')}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={80}
        />
        <button className="btn primary" type="submit">
          {t('Save version now')}
        </button>
      </form>
      {error && <p className="error-text">{error}</p>}
      {!versions ? (
        <p className="muted">{t('Loading…')}</p>
      ) : versions.length === 0 ? (
        <p className="muted">{t('No saved versions yet. A recovery point is created automatically while you edit.')}</p>
      ) : (
        <ul className="version-list" data-testid="version-list">
          {versions.map((v) => (
            <li key={v.id}>
              <div>
                {/* The app's own names are stored in English: shown in the reader's language. */}
                <strong>{t(v.label)}</strong>
                <span className="muted">{fmt(v.createdAt)}</span>
              </div>
              {confirming?.id === v.id ? (
                <span className="btn-row">
                  <button className="btn small" onClick={() => setConfirming(null)}>
                    {t('Cancel')}
                  </button>
                  <button className="btn small primary" onClick={() => restore(v)} data-testid="confirm-restore">
                    {t('Restore this version')}
                  </button>
                </span>
              ) : (
                <button className="btn small" onClick={() => setConfirming(v)}>
                  {t('Restore…')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        {t(
          'Restoring saves your current version here first, so you can always undo it. We keep autosaves for 30 days, and named versions until the map is deleted.',
        )}
      </p>
    </Dialog>
  );
}
