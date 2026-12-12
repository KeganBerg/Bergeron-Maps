import { useRef } from 'react';
import { useTr } from '../i18n/appText';
import { ACCEPT, addFiles, fileSize, FILE_MAX_BYTES, FILES_MAX, isPicture } from '../model/ticketFiles';
import { Icon } from '../ui/icons';
import type { TicketFile } from './ticketFiles';

/**
 * Files on a support ticket: the picker under a new ticket or a reply, and the files under each
 * message in the thread. Limits and wording live in model/ticketFiles.ts.
 */

/** "Attach files", the files chosen so far (each with Remove), and one quiet line with the limits. */
export function FilePicker({
  files,
  onChange,
  onProblem,
  disabled,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  /** A file that couldn't be added, in words, or null once things are fine again. */
  onProblem: (problem: string | null) => void;
  disabled?: boolean;
}) {
  const t = useTr();
  const input = useRef<HTMLInputElement>(null);
  const full = files.length >= FILES_MAX;
  return (
    <div className="ticket-files">
      {files.length > 0 && (
        <ul className="ticket-file-list">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="ticket-file" data-testid="ticket-file-chosen">
              <Icon name={isPicture(f.type) ? 'image' : 'note'} size={16} />
              <span className="ticket-file-name">{f.name}</span>
              <span className="muted small">{fileSize(f.size)}</span>
              <button
                type="button"
                className="icon-btn tiny"
                aria-label={t('Remove {name}', { name: f.name })}
                disabled={disabled}
                onClick={() => {
                  onChange(files.filter((_, j) => j !== i));
                  onProblem(null);
                }}
              >
                <Icon name="close" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="ticket-file-add">
        <button
          type="button"
          className="btn small"
          disabled={disabled || full}
          onClick={() => input.current?.click()}
          data-testid="ticket-attach"
        >
          <Icon name="attach" size={16} />
          {t('Attach files')}
        </button>
        <span className="muted small">
          {t('Pictures or PDFs, up to {max} files of {size} each.', { max: FILES_MAX, size: fileSize(FILE_MAX_BYTES) })}
        </span>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        hidden
        data-testid="ticket-file-input"
        onChange={(e) => {
          const r = addFiles(files, [...(e.target.files ?? [])]);
          e.target.value = '';
          onChange(r.files);
          onProblem(r.problem);
        }}
      />
    </div>
  );
}

/** The files sent with one message: pictures as small previews, PDFs as a named link. Each opens in a new tab. */
export function MessageFiles({ files, links }: { files: TicketFile[]; links: Map<string, string> }) {
  const t = useTr();
  if (!files.length) return null;
  return (
    <ul className="message-files">
      {files.map((f) => {
        const url = links.get(f.path);
        const label = `${f.name}, ${fileSize(f.size)}`;
        return (
          <li key={f.id} data-testid="message-file">
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer" className="message-file" title={label}>
                {isPicture(f.type) ? <img src={url} alt={f.name} loading="lazy" /> : <Icon name="note" size={18} />}
                <span className="ticket-file-name">{f.name}</span>
              </a>
            ) : (
              <span className="message-file muted" title={t('This file can’t be opened right now.')}>
                <Icon name="note" size={18} />
                <span className="ticket-file-name">{f.name}</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
