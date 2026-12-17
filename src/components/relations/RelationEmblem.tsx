import React, { useId } from 'react';

export const RelationEmblemShapes: React.FC<{
  symbol: string;
  color: string;
}> = ({ symbol, color }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  switch (symbol) {
    case 'spark':
      return (
        <svg className="w-full h-full" viewBox="0 0 24 24" fill={color}>
          <path d="M12 1.8C13.3 8.1 15.9 10.7 22.2 12C15.9 13.3 13.3 15.9 12 22.2C10.7 15.9 8.1 13.3 1.8 12C8.1 10.7 10.7 8.1 12 1.8Z" />
        </svg>
      );
    case 'flower': {
      const maskId = `rel-flower-mask-${uid}`;
      return (
        <svg className="w-full h-full" viewBox="0 0 24 24">
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width="24" height="24" fill="black" />
              <circle cx="12" cy="6.4" r="3.6" fill="white" />
              <circle cx="17.3" cy="10.3" r="3.6" fill="white" />
              <circle cx="15.3" cy="16.5" r="3.6" fill="white" />
              <circle cx="8.7" cy="16.5" r="3.6" fill="white" />
              <circle cx="6.7" cy="10.3" r="3.6" fill="white" />
              <circle cx="12" cy="12" r="4.1" fill="white" />
              <circle cx="12" cy="12" r="2.2" fill="black" />
            </mask>
          </defs>
          <rect x="0" y="0" width="24" height="24" fill={color} mask={`url(#${maskId})`} />
        </svg>
      );
    }
    case 'shield': {
      const maskId = `rel-shield-mask-${uid}`;
      return (
        <svg className="w-full h-full" viewBox="0 0 24 24">
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width="24" height="24" fill="black" />
              <path
                d="M12 2.2L3.5 5.9V11.2C3.5 16.5 7.1 21.3 12 22.7C16.9 21.3 20.5 16.5 20.5 11.2V5.9L12 2.2Z"
                fill="white"
              />
              <path
                d="M8.6 12.1L11 14.5L15.7 9.6"
                fill="none"
                stroke="black"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </mask>
          </defs>
          <rect x="0" y="0" width="24" height="24" fill={color} mask={`url(#${maskId})`} />
        </svg>
      );
    }
    case 'diamond': {
      const maskId = `rel-diamond-mask-${uid}`;
      return (
        <svg className="w-full h-full" viewBox="0 0 24 24">
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width="24" height="24" fill="black" />
              <polygon points="12,1.8 21.6,12 12,22.2 2.4,12" fill="white" />
              <path
                d="M12 5.4V18.6M5.8 12H18.2"
                fill="none"
                stroke="black"
                strokeOpacity="0.6"
                strokeWidth="1.35"
                strokeLinecap="round"
              />
            </mask>
          </defs>
          <rect x="0" y="0" width="24" height="24" fill={color} mask={`url(#${maskId})`} />
        </svg>
      );
    }
    case 'crown':
      return (
        <svg className="w-full h-full" viewBox="0 0 24 24" fill={color}>
          <path d="M4.2 16.5L2.4 7.2L8.2 11.4L12 4.6L15.8 11.4L21.6 7.2L19.8 16.5H4.2ZM4.5 18.2H19.5C19.8 18.2 20 18.4 20 18.7V19.5C20 19.8 19.8 20 19.5 20H4.5C4.2 20 4 19.8 4 19.5V18.7C4 18.4 4.2 18.2 4.5 18.2Z" />
        </svg>
      );
    case 'heart':
    default:
      return (
        <svg className="w-full h-full" viewBox="0 0 24 24" fill={color}>
          <path d="M12 21.35L10.55 20.03C5.4 15.36 2 12.27 2 8.5C2 5.42 4.42 3 7.5 3C9.24 3 10.91 3.81 12 5.08C13.09 3.81 14.76 3 16.5 3C19.58 3 22 5.42 22 8.5C22 12.27 18.6 15.36 13.45 20.03L12 21.35Z" />
        </svg>
      );
  }
};
