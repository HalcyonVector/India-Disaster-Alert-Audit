import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, SVGProps } from 'react';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';

export type Tip = { x: number; y: number; title: string; lines: string[] };

/** The measured width of a chart's box, so its SVG is drawn at real size and text never scales. */
export function useFrame() {
  const ref = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current!;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

type Props = {
  frame: ReturnType<typeof useFrame>;
  height: number;
  label: string;
  tip?: Tip | null;
  onLeave?: () => void;
  svgProps?: Pick<SVGProps<SVGSVGElement>, 'onPointerMove' | 'onKeyDown' | 'onClick' | 'tabIndex'>;
  children: ReactNode;
};

export function Chart({ frame, height, label, tip, onLeave, svgProps, children }: Props) {
  return (
    <VStack ref={frame.ref} className="chart" style={{ minHeight: height }}>
      {frame.width > 0 && (
        <svg
          width={frame.width}
          height={height}
          role="img"
          aria-label={label}
          onPointerLeave={onLeave}
          onBlur={onLeave}
          {...svgProps}
        >
          {children}
        </svg>
      )}
      {tip && <TipBox tip={tip} width={frame.width} />}
    </VStack>
  );
}

function TipBox({ tip, width }: { tip: Tip; width: number }) {
  const box = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = box.current!;
    const left = Math.min(
      Math.max(tip.x - element.offsetWidth / 2, 0),
      width - element.offsetWidth,
    );
    const above = tip.y - element.offsetHeight - 14;
    element.style.transform = `translate(${left}px, ${above < 0 ? tip.y + 14 : above}px)`;
  });
  return (
    <VStack ref={box} className="tip" role="status">
      <Text size="sm" weight="semibold" color="inherit">
        {tip.title}
      </Text>
      {tip.lines.map((line) => (
        <Text key={line} size="sm" color="inherit">
          {line}
        </Text>
      ))}
    </VStack>
  );
}
