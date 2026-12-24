import { Fragment } from 'react';

/** A line of a rule, with what goes between backticks as code. */
export function RuleText({ text }: { text: string }) {
  return text
    .split(/`([^`]+)`/)
    .map((part, i) => (i % 2 ? <code key={i}>{part}</code> : <Fragment key={i}>{part}</Fragment>));
}
