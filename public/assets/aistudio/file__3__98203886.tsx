<div className="flex min-h-[18px] w-full min-w-0 flex-nowrap items-center justify-center gap-1 overflow-hidden px-0.5">
  <VipUsername
    name={occupant.displayName}
    vipLevel={occupant.vipLevel}
    className="min-w-0 max-w-[calc(100%-32px)] truncate whitespace-nowrap text-[10.5px] font-semibold sm:text-[11px]"
  />
  {occupant.vipLevel > 0 && <RoomVipTag level={occupant.vipLevel} />}
</div>
