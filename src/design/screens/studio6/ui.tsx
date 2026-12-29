import type { ReactElement, ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/*
 * How shadcn/ui components sit inside the Studio screen.
 *
 * The screen's own sheet is scoped `@scope (.s6) to (.s6-foreign)`: an element
 * that carries FOREIGN, and everything inside it, is out of the canvas's
 * reach, so a shadcn Button keeps shadcn's look while the panel around it
 * keeps the owner's. The screen root carries `dark`, so the components take
 * the dark palette in index.css, which is the Studio's own colours; anything
 * that opens in a portal (a tooltip, a dialog, a select's list) is outside
 * that root and carries `dark` itself.
 */
export const FOREIGN = 's6-foreign';

/** A tooltip on anything: the shadcn Tooltip, in the dark palette. */
export function Tip({ label, side, children }: { label: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right'; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent className="dark" side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}
