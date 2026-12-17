import React, { useId } from 'react';
import { RelationType, relationTypeSpec } from '../../types/app';
import { RelationEmblemShapes } from '../relations/RelationEmblem';

type RelationWaveBeamProps = {
  relationType: RelationType;
  width?: number;
  compact?: boolean;
  celebration?: boolean;
  emblemAngleDeg?: number;
  className?: string;
};

export const RelationWaveBeam: React.FC<RelationWaveBeamProps> = ({
  relationType,
  width = 180,
  compact = false,
  celebration = false,
  emblemAngleDeg = 0,
  className = '',
}) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const spec = relationTypeSpec(relationType);

  const svgWidth = Math.max(96, width);
  const height = compact ? 30 : 42;
  const centerX = svgWidth / 2;
  const centerY = height / 2;
  const iconSize = compact ? 15 : 21;
  const iconGap = iconSize * 0.72;

  const leftPath = [
    `M 2 ${centerY}`,
    `C ${svgWidth * 0.10} ${centerY},`,
    `${svgWidth * 0.14} ${height * 0.18},`,
    `${svgWidth * 0.24} ${height * 0.33}`,
    `S ${svgWidth * 0.38} ${height * 0.80},`,
    `${centerX - iconGap} ${centerY}`,
  ].join(' ');

  const rightPath = [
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
          <stop offset="0%" stopColor={spec.beamDeep} stopOpacity="0" />
          <stop offset="22%" stopColor={spec.beamColor} stopOpacity="0.75" />
          <stop offset="50%" stopColor={spec.beamHighlight} stopOpacity="0.98" />
          <stop offset="78%" stopColor={spec.beamColor} stopOpacity="0.75" />
          <stop offset="100%" stopColor={spec.beamDeep} stopOpacity="0" />
        </linearGradient>

        <filter
          id={`relation-wave-blur-${id}`}
          x="-25%"
          y="-80%"
          width="150%"
          height="260%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur stdDeviation={celebration ? '3' : compact ? '1.4' : '2'} result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <radialGradient id={`relation-wave-halo-${id}`}>
          <stop
            offset="0%"
            stopColor={spec.beamHighlight}
            stopOpacity={celebration ? '0.8' : '0.46'}
          />
          <stop offset="100%" stopColor={spec.beamGlow} stopOpacity="0" />
        </radialGradient>

        <style>{`
          @keyframes relationWavePulse-${id} {
            0%, 100% { opacity: .76; transform: scale(.94); }
            50% { opacity: 1; transform: scale(1.08); }
          }
          @keyframes relationWaveFlow-${id} {
            0% { stroke-dashoffset: 100; opacity: 0.35; }
            45% { opacity: 0.95; }
            100% { stroke-dashoffset: -100; opacity: 0.35; }
          }
          .relation-wave-pulse-${id} {
            transform-box: fill-box;
            transform-origin: center;
            animation: relationWavePulse-${id} 2.4s ease-in-out infinite;
          }
          .relation-wave-flow-${id} {
            animation: relationWaveFlow-${id} 2.8s linear infinite;
          }
          @media (prefers-reduced-motion: reduce) {
            .relation-wave-pulse-${id},
            .relation-wave-flow-${id} { animation: none !important; }
          }
        `}</style>
      </defs>

      {/* توهج خفيف تحت الموجة */}
      <g
        stroke={spec.beamGlow}
        strokeWidth={celebration ? 6 : compact ? 3.5 : 4.5}
        strokeLinecap="round"
        opacity={celebration ? 0.68 : 0.38}
        filter={`url(#relation-wave-blur-${id})`}
      >
        <path d={leftPath} />
        <path d={rightPath} />
      </g>

      {/* الموجة الأساسية */}
      <g
        stroke={`url(#relation-wave-gradient-${id})`}
        strokeWidth={compact ? 1.8 : 2.2}
        strokeLinecap="round"
        filter={`url(#relation-wave-blur-${id})`}
      >
        <path d={leftPath} />
        <path d={rightPath} />
      </g>

      {/* بريق متدفق يتبع انحناء الموجة */}
      <g
        stroke="#FFFFFF"
        strokeWidth={compact ? 1.6 : 2}
        strokeLinecap="round"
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

      {/* نقطتا إضاءة ناعمتان على قمتي الموجة */}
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

      {/* هالة الرمز */}
      <circle
        cx={centerX}
        cy={centerY}
        r={celebration ? 20 : compact ? 12.5 : 16.5}
        fill={`url(#relation-wave-halo-${id})`}
        className={`relation-wave-pulse-${id}`}
      />

      {/* رمز نوع العلاقة (مع الحفاظ على استقامته عند دوران الشعاع) */}
      <g
        transform={
          emblemAngleDeg !== 0
            ? `rotate(${emblemAngleDeg} ${centerX} ${centerY})`
            : undefined
        }
      >
        <svg
          x={centerX - iconSize / 2}
          y={centerY - iconSize / 2}
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          overflow="visible"
          style={{ filter: `drop-shadow(0 0 4px ${spec.beamGlow})` }}
        >
          <RelationEmblemShapes
            symbol={spec.beamSymbol}
            color={spec.beamColor}
          />
        </svg>
      </g>
    </svg>
  );
};
