import React from 'react';
import { RelationType, relationTypeSpec } from '../../types/app';
import { RelationEmblemShapes } from '../relations/RelationEmblem';
import { RelationWaveBeam } from './RelationWaveBeam';

export { RelationEmblemShapes };

export const SeatRelationBeam: React.FC<{
  relationType: RelationType;
  compact?: boolean;
  roomFit?: boolean;
  widthPx?: number;
}> = ({ relationType, compact = false, roomFit = false, widthPx }) => {
  const spec = relationTypeSpec(relationType);
  const resolvedWidth = roomFit
    ? Math.max(28, Math.round(widthPx || 44))
    : compact
      ? 96
      : 132;

  return (
    <div
      className={`relative flex items-center justify-center select-none overflow-visible ${
        roomFit ? 'h-9' : compact ? 'w-[76px] sm:w-[88px] h-7' : 'w-28 sm:w-32 h-9'
      }`}
      style={roomFit ? { width: `${resolvedWidth}px` } : undefined}
      role="img"
      aria-label={`رابطة ${spec.label}`}
    >
      <RelationWaveBeam
        relationType={relationType}
        width={resolvedWidth}
        compact={compact || roomFit}
        variant={roomFit ? 'room' : 'default'}
        className="w-full h-full"
      />
    </div>
  );
};
