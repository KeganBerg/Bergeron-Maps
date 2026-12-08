import { useEffect, useState } from 'react';
import { pictureSpaceLine, type PictureSpace } from '../model/pictureSpace';
import { supabase } from './client';
import { loadPictureSpace } from './mapImages';

/**
 * One quiet line for account leads on Sites & people: how much of the company's space for map
 * pictures is used. Nothing shows while it loads or if it can't be read.
 */
export function PictureSpaceNote({ companyId }: { companyId: string }) {
  const [space, setSpace] = useState<PictureSpace | null>(null);
  useEffect(() => {
    let live = true;
    void loadPictureSpace(supabase!, companyId).then((s) => live && setSpace(s));
    return () => {
      live = false;
    };
  }, [companyId]);
  if (!space) return null;
  return (
    <p className="muted small" data-testid="picture-space">
      {pictureSpaceLine(space)}
    </p>
  );
}
