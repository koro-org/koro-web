import { Fragment } from 'react';

/** Ham kod; dar yerde kelimenin ortasından değil nokta ve alt çizgiden sonra bölünür. */
export function ActionCode({ action }: { action: string }) {
  return action.split(/(?<=[._])/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? <wbr /> : null}
      {part}
    </Fragment>
  ));
}
