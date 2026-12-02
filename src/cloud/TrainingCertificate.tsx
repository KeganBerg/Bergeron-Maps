import { useState } from 'react';
import { LESSONS } from '../model/lessons';
import { longDay, NAME_MAX } from '../model/trainingProgress';
import { BrandMark } from '../ui/Brand';
import { Icon } from '../ui/icons';
import { CourseProgress } from './TrainingLesson';
import { saveProgress, useTrainingProgress } from './trainingStore';

/**
 * What someone gets for finishing every video: a certificate with their name, company and the day,
 * ready to print or save as a PDF from the browser's print window. The name is theirs to type (the
 * app only knows their email); it is saved with their progress so it is there next time.
 */
export function Certificate({ email, company, day }: { email: string; company: string; day: string }) {
  const progress = useTrainingProgress();
  const [name, setName] = useState(progress.name ?? '');
  const shown = name.trim() || progress.name || email;

  const keepName = () => {
    const n = name.trim().slice(0, NAME_MAX);
    if (n !== (progress.name ?? '')) saveProgress({ ...progress, ...(n ? { name: n } : { name: undefined }) });
  };
  const print = () => {
    keepName();
    // Print only the certificate; the class comes off once the print window closes.
    document.body.classList.add('print-certificate');
    const off = () => {
      document.body.classList.remove('print-certificate');
      window.removeEventListener('afterprint', off);
    };
    window.addEventListener('afterprint', off);
    window.print();
  };

  return (
    <section className="course-finished" aria-labelledby="finished-title" data-testid="training-certificate">
      <div className="course-finished-text">
        <span className="done-mark big" aria-hidden="true">
          <Icon name="check" size={22} />
        </span>
        <h3 id="finished-title">You finished the course</h3>
        <p className="muted">
          All {LESSONS.length} videos are done. Here is your certificate. Print it, or save it as a PDF from the print
          window.
        </p>
        <CourseProgress progress={progress} />
        <label className="certificate-name">
          Name on the certificate
          <input
            value={name}
            maxLength={NAME_MAX}
            placeholder={email}
            onChange={(e) => setName(e.target.value)}
            onBlur={keepName}
            data-testid="certificate-name"
          />
        </label>
        <button className="btn primary" onClick={print}>
          Print certificate
        </button>
      </div>
      <div className="certificate" data-testid="certificate">
        <div className="certificate-inner">
          <BrandMark size={40} />
          <p className="certificate-kind">Certificate of completion</p>
          <p className="certificate-who">{shown}</p>
          <p className="certificate-what">
            completed Bergeron Maps University: {LESSONS.length} lessons on building, publishing and sharing parking
            maps.
          </p>
          <p className="certificate-meta">
            {company ? `${company}, ` : ''}
            {longDay(day)}
          </p>
        </div>
      </div>
    </section>
  );
}
