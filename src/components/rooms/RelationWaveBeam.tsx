import React, { useId } from 'react';
import { RelationType, relationTypeSpec } from '../../types/app';
import { RelationEmblemShapes } from '../relations/RelationEmblem';

type RelationWaveBeamProps = {
  relationType: RelationType;
  width?: number;
  compact?: boolean;
  celebration?: boolean;
  emblemAngleDeg?: number;
  variant?: 'default' | 'room';
  className?: string;
};

export const RelationWaveBeam: React.FC<RelationWaveBeamProps> = ({
  relationType,
  width = 180,
  compact = false,
  celebration = false,
  emblemAngleDeg = 0,
  variant = 'default',
  className = '',
}) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const spec = relationTypeSpec(relationType);

  const isRoom = variant === 'room';
  const svgWidth = isRoom ? Math.max(28, Math.round(width)) : Math.max(96, width);
  const height = isRoom ? 36 : compact ? 30 : 42;
  const centerX = svgWidth / 2;
  const centerY = height / 2;
  const iconSize = isRoom
    ? svgWidth >= 56
      ? 24
      : svgWidth >= 48
        ? 22
        : svgWidth >= 38
          ? 20
          : 18.5
    : compact
      ? 15
      : 21;
  const iconGap = isRoom ? Math.max(10, iconSize * 0.54) : iconSize * 0.72;

  const leftEndX = Math.max(3, centerX - iconGap);
  const rightStartX = Math.min(svgWidth - 3, centerX + iconGap);
  const leftSpan = Math.max(4, leftEndX - 0.5);
  const rightSpan = Math.max(4, svgWidth - 0.5 - rightStartX);
  const archLift = isRoom ? Math.min(5.8, Math.max(4.2, svgWidth * 0.1)) : 0;
  const wingEdgeY = isRoom ? centerY + 1.8 : centerY;
  const emblemCenterY = isRoom ? centerY - archLift * 0.42 : centerY;
  const wingMeetY = isRoom ? centerY - archLift * 0.56 : centerY;

  const leftPath = isRoom
    ? [
        `M 0.5 ${wingEdgeY.toFixed(1)}`,
        `Q ${(0.5 + leftSpan * 0.48).toFixed(1)} ${(centerY - archLift * 1.15).toFixed(1)},`,
        `${leftEndX.toFixed(1)} ${wingMeetY.toFixed(1)}`,
      ].join(' ')
    : [
        `M 2 ${centerY}`,
        `C ${svgWidth * 0.10} ${centerY},`,
        `${svgWidth * 0.14} ${height * 0.18},`,
        `${svgWidth * 0.24} ${height * 0.33}`,
        `S ${svgWidth * 0.38} ${height * 0.80},`,
        `${centerX - iconGap} ${centerY}`,
      ].join(' ');

  const rightPath = isRoom
    ? [
        `M ${rightStartX.toFixed(1)} ${wingMeetY.toFixed(1)}`,
        `Q ${(rightStartX + rightSpan * 0.52).toFixed(1)} ${(centerY - archLift * 1.15).toFixed(1)},`,
        `${(svgWidth - 0.5).toFixed(1)} ${wingEdgeY.toFixed(1)}`,
      ].join(' ')
    : [
        `M ${centerX + iconGap} ${centerY}`,
        `C ${svgWidth * 0.62} ${height * 0.80},`,
        `${svgWidth * 0.66} ${height * 0.48},`,
        `${svgWidth * 0.76} ${height * 0.33}`,
        `S ${svgWidth * 0.90} ${centerY},`,
        `${svgWidth - 2} ${centerY}`,
      ].join(' ');

  return (
    <svg
      className={`relation-wave-beam ${className}`}
      width={svgWidth}
      height={height}
      viewBox={`0 0 ${svgWidth} ${height}`}
      role="img"
      aria-label={`رابطة ${spec.label}`}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      style={{ display: 'block', overflow: 'visible', flex: 'none' }}
    >
      <defs>
        <linearGradient
          id={`relation-wave-gradient-${id}`}
          x1="0"
          y1="0"
          x2={svgWidth}
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          {isRoom ? (
            <>
              <stop offset="0%" stopColor={spec.beamDeep} stopOpacity="0" />
              <stop offset="8%" stopColor={spec.beamColor} stopOpacity="0.82" />
              <stop offset="24%" stopColor={spec.accentHex} stopOpacity="0.98" />
              <stop offset="50%" stopColor={spec.accentHex} stopOpacity="1" />
              <stop offset="76%" stopColor={spec.accentHex} stopOpacity="0.98" />
              <stop offset="92%" stopColor={spec.beamColor} stopOpacity="0.82" />
              <stop offset="100%" stopColor={spec.beamDeep} stopOpacity="0" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor={spec.beamDeep} stopOpacity="0" />
              <stop offset="22%" stopColor={spec.beamColor} stopOpacity="0.75" />
              <stop offset="50%" stopColor={spec.beamHighlight} stopOpacity="0.98" />
              <stop offset="78%" stopColor={spec.beamColor} stopOpacity="0.75" />
              <stop offset="100%" stopColor={spec.beamDeep} stopOpacity="0" />
            </>
          )}
        </linearGradient>

        {isRoom && (
          <linearGradient
            id={`relation-emblem-grad-${id}`}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stopColor={spec.beamHighlight} />
            <stop offset="32%" stopColor={spec.accentHex} />
            <stop offset="100%" stopColor={spec.beamColor} />
          </linearGradient>
        )}

        <filter
          id={`relation-wave-blur-${id}`}
          x={isRoom ? '-20%' : '-25%'}
          y={isRoom ? '-220%' : '-80%'}
          width={isRoom ? '140%' : '150%'}
          height={isRoom ? '540%' : '260%'}
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur
            stdDeviation={isRoom ? '1.6' : celebration ? '3' : compact ? '1.4' : '2'}
            result="blur"
          />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <radialGradient id={`relation-wave-halo-${id}`}>
          <stop
            offset="0%"
            stopColor={spec.accentHex}
            stopOpacity={isRoom ? '0.42' : celebration ? '0.8' : '0.46'}
          />
          {isRoom && (
            <stop offset="58%" stopColor={spec.beamGlow} stopOpacity="0.22" />
          )}
          <stop offset="100%" stopColor={spec.beamGlow} stopOpacity="0" />
        </radialGradient>

        <style>{`
          @keyframes relationWavePulse-${id} {
            0%, 100% { opacity: ${isRoom ? '.88' : '.76'}; transform: scale(${isRoom ? '1' : '.94'}); }
            50% { opacity: 1; transform: scale(${isRoom ? '1' : '1.08'}); }
          }
          @keyframes relationWaveFlow-${id} {
            0% { stroke-dashoffset: 100; opacity: 0.25; }
            45% { opacity: 0.95; }
            100% { stroke-dashoffset: -100; opacity: 0.25; }
          }
          .relation-wave-pulse-${id} {
            transform-box: fill-box;
            transform-origin: center;
            animation: relationWavePulse-${id} ${isRoom ? '3.4s' : '2.4s'} ease-in-out infinite;
          }
          .relation-wave-flow-${id} {
            animation: relationWaveFlow-${id} 2.8s linear infinite;
          }
          @media (prefers-reduced-motion: reduce) {
            .relation-wave-pulse-${id} {
              animation: none !important;
              opacity: 0.94 !important;
              transform: scale(1) !important;
            }
            .relation-wave-flow-${id} {
              animation: none !important;
              stroke-dasharray: none !important;
              opacity: 0.4 !important;
            }
          }
        `}</style>
      </defs>

      {/* توهج ناعم ومحدود بلون العلاقة بأطراف متلاشية */}
      <g
        stroke={isRoom ? `url(#relation-wave-gradient-${id})` : spec.beamGlow}
        strokeWidth={isRoom ? 5.6 : celebration ? 6 : compact ? 3.5 : 4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={isRoom ? 0.45 : celebration ? 0.68 : 0.38}
        filter={`url(#relation-wave-blur-${id})`}
      >
        <path d={leftPath} />
        <path d={rightPath} />
      </g>

      {/* الخط المنحني الرئيسي بسماكة واضحة ورفيعة */}
      <g
        stroke={`url(#relation-wave-gradient-${id})`}
        strokeWidth={isRoom ? 2.35 : compact ? 1.8 : 2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        filter={isRoom ? undefined : `url(#relation-wave-blur-${id})`}
      >
        <path d={leftPath} />
        <path d={rightPath} />
      </g>

      {/* بريق متدفق للعرض خارج الروم فقط */}
      {!isRoom && (
        <>
          <g
            stroke="#FFFFFF"
            strokeWidth={compact ? 1.6 : 2}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.85"
          >
            <path
              d={leftPath}
              pathLength={100}
              strokeDasharray="16 84"
              className={`relation-wave-flow-${id}`}
            />
            <path
              d={rightPath}
              pathLength={100}
              strokeDasharray="16 84"
              className={`relation-wave-flow-${id}`}
            />
          </g>

          <circle
            cx={svgWidth * 0.21}
            cy={height * 0.29}
            r={compact ? 1.3 : 1.7}
            fill="#FFFFFF"
            opacity="0.92"
          />
          <circle
            cx={svgWidth * 0.79}
            cy={height * 0.29}
            r={compact ? 1.3 : 1.7}
            fill="#FFFFFF"
            opacity="0.92"
          />
        </>
      )}

      {/* هالة خفيفة حول الرمز الوسطي */}
      <circle
        cx={centerX}
        cy={emblemCenterY}
        r={isRoom ? iconSize * 0.85 : celebration ? 20 : compact ? 12.5 : 16.5}
        fill={`url(#relation-wave-halo-${id})`}
        className={`relation-wave-pulse-${id}`}
      />

      {/* رمز نوع العلاقة في المنتصف */}
      <g
        transform={
          emblemAngleDeg !== 0
            ? `rotate(${emblemAngleDeg} ${centerX} ${emblemCenterY})`
            : undefined
        }
      >
        <svg
          x={centerX - iconSize / 2}
          y={emblemCenterY - iconSize / 2}
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          overflow="visible"
          style={{
            filter: isRoom
              ? `drop-shadow(0 1.5px 2.6px rgba(0,0,0,0.86)) drop-shadow(0 0 6px ${spec.beamGlow})`
              : `drop-shadow(0 0 4px ${spec.beamGlow})`,
          }}
        >
          <RelationEmblemShapes
            symbol={spec.beamSymbol}
            color={isRoom ? `url(#relation-emblem-grad-${id})` : spec.beamColor}
          />
        </svg>
      </g>
    </svg>
  );
};
