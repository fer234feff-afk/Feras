import React from 'react';
import { RelationType, relationTypeSpec } from '../../types/app';
import { RelationEmblemShapes } from '../relations/RelationEmblem';
import { RelationWaveBeam } from './RelationWaveBeam';

export { RelationEmblemShapes };

export const SeatRelationBeam: React.FC<{
  relationType: RelationType;
  compact?: boolean;
}> = ({ relationType, compact = false }) => {
  const spec = relationTypeSpec(relationType);

  return (
    <div
      className={`relative flex items-center justify-center select-none overflow-visible ${
        compact ? 'w-[76px] sm:w-[88px] h-7' : 'w-28 sm:w-32 h-9'
      }`}
      role="img"
      aria-label={`رابطة ${spec.label}`}
    >
      <RelationWaveBeam
        relationType={relationType}
        width={compact ? 96 : 132}
        compact={compact}
        className="w-full h-full"
      />
    </div>
  );
};
