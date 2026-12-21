import { useTr } from '../i18n/appText';
import { LANGUAGES, type LanguageCode } from '../i18n/languages';
import { DropdownSelect } from './DropdownSelect';

/**
 * The language a printed sign is written in, from the ones the map viewer speaks. Listed by
 * each language's own name with the English one beside it, as in the language picker.
 */
export function SignLanguageField({ value, onChange }: { value: LanguageCode; onChange: (v: LanguageCode) => void }) {
  const t = useTr();
  return (
    <div className="sign-language">
      <span>{t('Language')}</span>
      <DropdownSelect
        value={value}
        options={LANGUAGES.map((l) => ({
          value: l.code,
          label: l.native === l.english ? l.native : `${l.native} (${l.english})`,
        }))}
        onChange={onChange}
        label={t('Language on the sign')}
        testId="sign-language"
      />
    </div>
  );
}
