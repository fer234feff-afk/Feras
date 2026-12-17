import React, { useLayoutEffect, useState } from 'react';
import { Relationship, RelationType } from '../../types/app';
import { RelationWaveBeam } from './RelationWaveBeam';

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
      angleDeg: number;
      beamWidth: number;
      scale: number;
      level: number;
      speaking: boolean;
    }>
  >([]);

  const dependencyKey = links
    .map((l) => `${l.id}:${l.seatA}:${l.seatB}:${l.speaking}:${l.level}`)
    .join('|');

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateCoords = () => {
      const containerRect = container.getBoundingClientRect();
      const newCoords = links
        .map((link) => {
          const elA = container.querySelector(`[data-seat-avatar="${link.seatA}"]`);
          const elB = container.querySelector(`[data-seat-avatar="${link.seatB}"]`);
          if (!elA || !elB) return null;

          const rectA = elA.getBoundingClientRect();
          const rectB = elB.getBoundingClientRect();

          const x1 = rectA.left + rectA.width / 2 - containerRect.left;
          const y1 = rectA.top + rectA.height / 2 - containerRect.top;
          const x2 = rectB.left + rectB.width / 2 - containerRect.left;
          const y2 = rectB.top + rectB.height / 2 - containerRect.top;

          let startX = x1;
          let startY = y1;
          let endX = x2;
          let endY = y2;

          // Normalize order so dx >= 0 (beam points left-to-right, emblem stays upright)
          if (endX < startX || (endX === startX && endY < startY)) {
            startX = x2;
            startY = y2;
            endX = x1;
            endY = y1;
          }

          const dx = endX - startX;
          const dy = endY - startY;
          const centerDist = Math.hypot(dx, dy);
          if (centerDist < 10) return null;

          const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
          const midX = (startX + endX) / 2;
          const midY = (startY + endY) / 2;

          const radius = Math.max(rectA.width, rectB.width) / 2;
          const idealSpan = Math.max(68, centerDist - radius * 1.4);
          const beamWidth = Math.round(idealSpan);
          const svgWidth = Math.max(96, beamWidth);
          const scale = Math.min(1, idealSpan / svgWidth);

          return {
            id: link.id,
            rel: link.rel,
            relationType: link.rel.relationType,
            midX,
            midY,
            angleDeg,
            beamWidth,
            scale,
            level: link.level,
            speaking: link.speaking,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      setCoords(newCoords);
    };

    updateCoords();

    const resizeObserver = new ResizeObserver(() => {
      updateCoords();
    });
    resizeObserver.observe(container);

    window.addEventListener('resize', updateCoords);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateCoords);
    };
  }, [containerRef, dependencyKey]);

  if (coords.length === 0) return null;

  return (
    <div className="absolute inset-0 w-full h-full pointer-events-none z-10 overflow-visible">
      {coords.map((item) => (
        <div
          key={item.id}
          style={{
            position: 'absolute',
            left: `${item.midX}px`,
            top: `${item.midY}px`,
            transform: `translate(-50%, -50%) rotate(${item.angleDeg}deg) scale(${item.scale})`,
            transformOrigin: 'center center',
          }}
          className="pointer-events-none"
        >
          <RelationWaveBeam
            relationType={item.relationType}
            width={item.beamWidth}
            compact={true}
            celebration={false}
            emblemAngleDeg={-item.angleDeg}
          />
        </div>
      ))}

      {coords.map((item) => (
        <button
          key={`touch-${item.id}`}
          type="button"
          onClick={() => onSelectRelation?.(item.rel)}
          title={`علاقة مستوى ${item.level}`}
          aria-label="عرض تفاصيل العلاقة"
          className="pointer-events-auto absolute w-11 h-11 -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer z-20 focus:outline-none flex items-center justify-center group"
          style={{
            left: `${item.midX}px`,
            top: `${item.midY}px`,
          }}
        >
          <span className="sr-only">تفاصيل العلاقة مستوى {item.level}</span>
        </button>
      ))}
    </div>
  );
};
