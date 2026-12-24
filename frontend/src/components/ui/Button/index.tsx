import { createLink } from '@tanstack/react-router';
import { forwardRef } from 'react';
import { Base, Icon, type Size, type Variant } from './style';

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  block?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = 'secondary', size = 'md', block = false, type = 'button', ...rest },
  ref,
) {
  return <Base ref={ref} type={type} $variant={variant} $size={size} $block={block} {...rest} />;
});

type IconProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  active?: boolean;
};

/** Square icon-only button; `label` is required for screen readers and the tooltip. */
export const IconButton = forwardRef<HTMLButtonElement, IconProps>(function IconButton(
  { label, active = false, type = 'button', ...rest },
  ref,
) {
  return <Icon ref={ref} type={type} aria-label={label} title={label} $active={active} {...rest} />;
});

type AnchorProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: Variant;
  size?: Size;
};

/** A plain link that looks like a button, e.g. a file to download. */
export const AnchorButton = forwardRef<HTMLAnchorElement, AnchorProps>(function AnchorButton(
  { variant = 'secondary', size = 'md', ...rest },
  ref,
) {
  return <Base as="a" ref={ref} $variant={variant} $size={size} $block={false} {...rest} />;
});

/** A router link that looks like a button, for actions that open another page. */
export const ButtonLink = createLink(AnchorButton);
