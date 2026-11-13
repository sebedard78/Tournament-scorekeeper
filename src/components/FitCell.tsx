import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * One line of the board, sized to fill its cell the way the Windows scoreboard
 * did it: draw the text, measure it, and scale it until it fills the cell's
 * width and height. Measuring repeats until it settles, so rounding and a font
 * that lands late cannot leave a line spilling out of its box, and the cell is
 * re-measured whenever it changes size — so the board fills whatever screen it
 * is put on.
 *
 * `factor` is the Setup scale: 1 fills the cell, less leaves the type smaller.
 */
export function FitCell({
  className,
  factor = 1,
  children,
}: {
  className: string;
  factor?: number;
  children: ReactNode;
}) {
  const cell = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = cell.current;
    if (!box) return;

    const fit = () => {
      const content = box.firstElementChild as HTMLElement | null;
      if (!content) return;

      let size = 100;
      box.style.fontSize = `${size}px`;

      // Measuring and scaling converges in one step for text; the extra passes
      // absorb rounding, and the loop stops as soon as the line fits.
      for (let pass = 0; pass < 4; pass += 1) {
        const width = Math.max(content.scrollWidth, 1);
        const height = Math.max(content.scrollHeight, 1);
        const room = Math.min(box.clientWidth / width, box.clientHeight / height);
        if (!Number.isFinite(room) || room <= 0) break;
        if (Math.abs(room - 1) < 0.01) break;
        size = Math.min(size * room, 4000);
        box.style.fontSize = `${size}px`;
      }

      // A little air inside the border, then Setup's own scale on top.
      box.style.fontSize = `${Math.max(6, size * 0.97 * factor)}px`;
    };

    fit();
    // Start again once the layout below has settled and the font is really in.
    const frame = requestAnimationFrame(fit);
    void document.fonts?.ready.then(fit);

    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [children, factor]);

  return (
    <div className={className} ref={cell}>
      <div className="court-fit">{children}</div>
    </div>
  );
}
