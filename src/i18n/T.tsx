import { Fragment, type ReactNode } from 'react';
import { useTr } from './appText';

/**
 * A sentence with parts that aren't plain text, like a bold name or a link:
 * `<T text="Remove {name} from this site?" name={<strong>{person}</strong>} />`.
 * The sentence is translated whole, so each language can put {name} where
 * its grammar wants it.
 */
export function T({ text, ...parts }: { text: string } & Record<string, ReactNode>) {
  const t = useTr();
  const pieces = t(text).split(/(\{\w+\})/);
  return (
    <>
      {pieces.map((piece, i) => {
        const key = /^\{(\w+)\}$/.exec(piece)?.[1];
        return <Fragment key={i}>{key && key in parts ? parts[key] : piece}</Fragment>;
      })}
    </>
  );
}
