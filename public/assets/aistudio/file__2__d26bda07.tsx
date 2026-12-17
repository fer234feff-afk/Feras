type RoomVipPalette = {
  color: string;
  border: string;
  background: string;
};

function getRoomVipPalette(level: number): RoomVipPalette {
  if (level <= 8) {
    return {
      color: '#8EF0B3',
      border: 'rgba(102, 224, 151, 0.75)',
      background: 'rgba(38, 120, 73, 0.20)',
    };
  }

  if (level <= 10) {
    return {
      color: '#91D8FF',
      border: 'rgba(91, 190, 255, 0.78)',
      background: 'rgba(37, 106, 160, 0.20)',
    };
  }

  if (level <= 12) {
    return {
      color: '#D7A5FF',
      border: 'rgba(183, 111, 255, 0.78)',
      background: 'rgba(112, 54, 160, 0.20)',
    };
  }

  if (level <= 14) {
    return {
      color: '#F4D18C',
      border: 'rgba(213, 169, 92, 0.8)',
      background: 'rgba(137, 97, 38, 0.20)',
    };
  }

  if (level === 15) {
    return {
      color: '#FFB18A',
      border: 'rgba(246, 133, 93, 0.78)',
      background: 'rgba(150, 72, 49, 0.20)',
    };
  }

  if (level <= 17) {
    return {
      color: '#FFA0D0',
      border: 'rgba(231, 103, 174, 0.78)',
      background: 'rgba(139, 48, 97, 0.20)',
    };
  }

  return {
    color: '#F5E5B4',
    border: 'rgba(225, 202, 145, 0.82)',
    background: 'rgba(138, 119, 75, 0.22)',
  };
}

const RoomVipTag: React.FC<{ level: number }> = ({ level }) => {
  if (level <= 0) return null;

  const palette = getRoomVipPalette(level);

  return (
    <span
      aria-label={`VIP ${level}`}
      className="inline-flex h-[17px] min-w-[27px] shrink-0 items-center justify-center rounded-[5px] border px-1 text-[9px] font-extrabold leading-none tracking-tight"
      style={{
        color: palette.color,
        borderColor: palette.border,
        background: palette.background,
      }}
    >
      V{level}
    </span>
  );
};
