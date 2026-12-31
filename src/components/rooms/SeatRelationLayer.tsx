import React, { useLayoutEffect, useState } from 'react';
import { Relationship, RelationType } from '../../types/app';
import { SeatRelationBeam } from './SeatRelationBeam';

export interface SeatRelationBadge {
  accentHex: string;
  beamDeep: string;
  beamGlow: string;
  level: number;
  symbol?: string;
  label?: string;
  relationType?: string;
  relationship?: Relationship;
}

export interface SeatRelationLink {
  id: string;
  rel: Relationship;
  seatA: number;
  seatB: number;
  speaking: boolean;
  level: number;
}

interface SeatRelationLayerProps {
  containerRef: React.RefObject<HTMLElement | null>;
  links: SeatRelationLink[];
  onSelectRelation?: (rel: Relationship) => void;
}

export const SeatRelationLayer: React.FC<SeatRelationLayerProps> = ({
  containerRef,
  links,
  onSelectRelation,
}) => {
  const [coords, setCoords] = useState<
    Array<{
      id: string;
      rel: Relationship;
      relationType: RelationType;
      midX: number;
      midY: number;
      beamWidth: number;
      touchWidth: number;
      level: number;
      speaking: boolean;
    }>
  >([]);

  const dependencyKey = links
    .map((l) => `${l.id}:${l.seatA}:${l.seatB}:${l.speaking}:${l.level}`)
    .join('|');

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      setCoords((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const updateCoords = () => {
      const containerRect = container.getBoundingClientRect();
      const newCoords = links
        .map((link) => {
          const elA = container.querySelector(`[data-seat-avatar="${link.seatA}"]`);
          const elB = container.querySelector(`[data-seat-avatar="${link.seatB}"]`);
          if (!elA || !elB) return null;

          const rectA = elA.getBoundingClientRect();
          const rectB = elB.getBoundingClientRect();

          const leftRect = rectA.left <= rectB.left ? rectA : rectB;
          const rightRect = rectA.left <= rectB.left ? rectB : rectA;

          const y1 = rectA.top + rectA.height / 2 - containerRect.top;
          const y2 = rectB.top + rectB.height / 2 - containerRect.top;
          const dy = Math.abs(y2 - y1);
          const minHeight = Math.min(rectA.height, rectB.height);
          const edgeGap = rightRect.left - leftRect.right;

          // Only render horizontally aligned same-row adjacent pairs with positive clear space
          if (edgeGap < 14 || dy > minHeight * 0.35) return null;

          const midX = (leftRect.right + rightRect.left) / 2 - containerRect.left;
          const midY = (y1 + y2) / 2;
          const beamWidth = Math.max(28, Math.round(edgeGap + 8));
          const touchWidth = Math.min(Math.max(22, Math.round(edgeGap - 4)), 40);

          return {
            id: link.id,
            rel: link.rel,
            relationType: link.rel.relationType,
            midX,
            midY,
            beamWidth,
            touchWidth,
            level: link.level,
            speaking: link.speaking,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      setCoords((prev) => {
        if (
          prev.length === newCoords.length &&
          prev.every((p, idx) => {
            const n = newCoords[idx];
            return (
              p.id === n.id &&
              p.relationType === n.relationType &&
              p.midX === n.midX &&
              p.midY === n.midY &&
              p.beamWidth === n.beamWidth &&
              p.touchWidth === n.touchWidth &&
              p.level === n.level &&
              p.speaking === n.speaking
            );
          })
        ) {
          return prev;
        }
        return newCoords;
      });
    };

    let scheduledRaf = 0;
    const scheduleUpdate = () => {
      if (scheduledRaf) return;
      scheduledRaf = window.requestAnimationFrame(() => {
        scheduledRaf = 0;
        updateCoords();
      });
    };

    updateCoords();
    const rafId = window.requestAnimationFrame(updateCoords);

    const resizeObserver = new ResizeObserver(() => {
      scheduleUpdate();
    });
    resizeObserver.observe(container);

    window.addEventListener('resize', scheduleUpdate);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (scheduledRaf) window.cancelAnimationFrame(scheduledRaf);
      resizeObserver.disconnect();
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [containerRef, dependencyKey]);

  if (coords.length === 0) return null;

  return (
    <>
      <div className="absolute inset-0 w-full h-full pointer-events-none z-[5] overflow-visible">
        {coords.map((item) => (
          <div
            key={item.id}
            style={{
              position: 'absolute',
              left: `${item.midX}px`,
              top: `${item.midY}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className="pointer-events-none"
          >
            <SeatRelationBeam
              relationType={item.relationType}
              compact
              roomFit
              widthPx={item.beamWidth}
            />
          </div>
        ))}
      </div>

      <div className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible">
        {coords.map((item) => (
          <button
            key={`touch-${item.id}`}
            type="button"
            onClick={() => onSelectRelation?.(item.rel)}
            title={`علاقة مستوى ${item.level}`}
            aria-label="عرض تفاصيل العلاقة"
            className="pointer-events-auto absolute h-7 -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 flex items-center justify-center"
            style={{
              left: `${item.midX}px`,
              top: `${item.midY}px`,
              width: `${item.touchWidth}px`,
            }}
          >
            <span className="sr-only">تفاصيل العلاقة مستوى {item.level}</span>
          </button>
        ))}
      </div>
    </>
  );
};
