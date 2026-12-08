import { useTr } from '../i18n/appText';
import { lessonFor, lessonLength, lessonLink, type LessonTopic } from '../model/lessons';

/**
 * "Watch how, 2 min": a quiet link to the training video for a step, for people who'd rather
 * see it done first. Opens the lesson on the Training page in a new tab, so the page stays put.
 */
export function WatchHow({ topic }: { topic?: LessonTopic }) {
  const t = useTr();
  const lesson = topic && lessonFor(topic);
  if (!lesson) return null;
  return (
    <a
      className="watch-how small"
      href={lessonLink(lesson)}
      target="_blank"
      rel="noopener"
      data-testid={`watch-${topic}`}
    >
      {t('Watch how, {length}', { length: lessonLength(lesson) })}
      <span className="sr-only">{t(': {title} (opens in a new tab)', { title: t(lesson.title) })}</span>
    </a>
  );
}
