import { useState } from 'react';
import { ConfirmDialog } from '../ui/Dialog';
import { setWhiteLabel, useBranding } from './brandingStore';

/**
 * All accounts: whether the company has the paid white-label add-on, and the admin's switch for
 * it. Turning it on lets the account lead set up branding (cloud/BrandingPage.tsx); turning it off
 * (they stopped paying or left) hides the Branding page and keeps what they set.
 */
export function WhiteLabelSwitch({
  companyId,
  companyName,
  act,
}: {
  companyId: string;
  companyName: string;
  act: (fn: () => PromiseLike<{ error: unknown }>, ok: string) => Promise<void>;
}) {
  const { branding, loaded, reload } = useBranding(companyId);
  const [confirming, setConfirming] = useState(false);
  if (!loaded) return null;
  const on = branding.enabled;
  const flip = async () => {
    setConfirming(false);
    await act(
      () => setWhiteLabel(companyId, !on),
      on ? `White-label turned off for ${companyName}.` : `White-label turned on for ${companyName}.`,
    );
    reload();
  };
  return (
    <p className="muted small admin-contract" data-testid="white-label-status">
      White-label: {on ? 'on' : 'off'}{' '}
      <button className="link" onClick={() => setConfirming(true)} data-testid="white-label-toggle">
        {on ? 'Turn off' : 'Turn on'}
      </button>
      {confirming && (
        <ConfirmDialog
          title={on ? 'Turn off white-label?' : 'Turn on white-label?'}
          message={
            on
              ? `${companyName} goes back to the standard look. Their branding is kept in case it is turned on again.`
              : `Only turn this on once ${companyName} has paid the white-label fee. Their account lead can then set up their logo and colors from Branding.`
          }
          confirmLabel={on ? 'Turn off' : 'Turn on'}
          danger={on}
          onConfirm={() => void flip()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </p>
  );
}
