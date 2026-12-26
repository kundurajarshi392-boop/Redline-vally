import { useState } from 'react';
import { Award, Car, Check, DoorOpen, PanelBottomClose, PanelBottomOpen, Sofa, UserCheck } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { FURNITURE_CATALOG, WARDROBE_SUITS, WORLD_HOUSES } from '../data/phase3WorldContent';
import { PHASE2_CARS, PHASE2_RACERS } from '../data/phase2Content';
import { ControlInputs } from '../types/game';
import { MobileTouchPad } from './MobileTouchPad';

interface HouseInteriorModalProps {
  onExitHouse: () => void;
  onOpenGarageCustomise: () => void;
  onTouchInput: (partial: Partial<ControlInputs>) => void;
}

type HouseTab = 'furnish' | 'garage' | 'trophies' | 'wardrobe';

export function HouseInteriorModal({
  onExitHouse,
  onOpenGarageCustomise,
  onTouchInput,
}: HouseInteriorModalProps) {
  const {
    activeHouseId,
    save,
    wardrobeSuitId,
    showTouchControls,
    setWardrobeSuitId,
    buyFurniture,
    toggleFurnitureInHouse,
    selectCar,
    selectRacer,
    getActiveRacer,
    getActiveEffectiveCar,
  } = useGameStore();

  const [tab, setTab] = useState<HouseTab>('furnish');
  const [drawerOpen, setDrawerOpen] = useState(true);

  const house = WORLD_HOUSES.find((h) => h.id === activeHouseId) || WORLD_HOUSES[0];
  const owner = PHASE2_RACERS.find((r) => r.id === house.racerId) || PHASE2_RACERS[0];
  const activeRacer = getActiveRacer();
  const activeCar = getActiveEffectiveCar();
  const placedIds = save.placedFurnitureByHouse[house.id] || [];

  return (
    <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between pt-safe pb-safe px-safe md:p-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="pointer-events-auto bg-[#0B0E14]/92 border border-white/12 rounded-xl px-3 py-2 sm:px-4 sm:py-3 flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate">
              {owner.name} Residence · {owner.locality}
            </div>
            <div className="font-display text-base sm:text-lg md:text-xl font-bold text-white truncate">
              {house.name}
            </div>
          </div>
          <div className="h-7 sm:h-8 w-px bg-white/10 shrink-0" />
          <div className="shrink-0">
            <div className="text-[10px] sm:text-[11px] text-slate-400">Balance</div>
            <div className="font-mono-tabular text-xs sm:text-sm font-bold text-amber-400">
              {save.tokens.toLocaleString()} CR
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-[#0B0E14]/92 border border-white/15 text-slate-200 hover:bg-[#151B27] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {drawerOpen ? (
              <PanelBottomClose className="w-4 h-4 text-[#FF3B30]" />
            ) : (
              <PanelBottomOpen className="w-4 h-4 text-emerald-400" />
            )}
            <span>{drawerOpen ? 'Hide Menu' : 'Room Menu'}</span>
          </button>

          <button
            type="button"
            onClick={onExitHouse}
            className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-lg bg-[#FF3B30] hover:bg-[#E02E24] text-white text-xs md:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <DoorOpen className="w-4 h-4" />
            <span className="sm:hidden">Exit</span>
            <span className="hidden sm:inline">Exit House (F)</span>
          </button>
        </div>
      </div>

      {/* Left Side Interior Drawer / Mobile Collapsible Bottom Sheet */}
      {drawerOpen ? (
        <div className="flex-1 flex items-end md:items-center justify-start pt-3 md:pt-4 overflow-hidden">
          <aside className="pointer-events-auto w-full md:w-[410px] max-h-[50dvh] md:max-h-full bg-[#0C1018]/94 border border-white/12 rounded-t-2xl md:rounded-xl flex flex-col overflow-hidden">
            <div className="grid grid-cols-4 border-b border-white/10 bg-[#121722] p-1 gap-1 shrink-0">
              {(
                [
                  { id: 'furnish', label: 'Furnish', Icon: Sofa },
                  { id: 'garage', label: 'Garage', Icon: Car },
                  { id: 'trophies', label: 'Trophies', Icon: Award },
                  { id: 'wardrobe', label: 'Wardrobe', Icon: UserCheck },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`min-h-[38px] py-2 px-1.5 sm:px-2 rounded-md text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer ${
                    tab === id
                      ? 'bg-[#FF3B30] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <div className="p-3.5 sm:p-4 overflow-y-auto mobile-scroll space-y-3">
            {tab === 'furnish' && (
              <>
                <div className="text-xs text-slate-400">
                  Buy and place furniture inside {house.name}. Changes appear live in the 3D room.
                </div>
                {FURNITURE_CATALOG.map((item) => {
                  const owned = save.ownedFurnitureIds.includes(item.id);
                  const placed = placedIds.includes(item.id);
                  const canAfford = save.tokens >= item.priceTokens;
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg bg-[#141A25] border border-white/8 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">{item.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {item.description}
                        </div>
                      </div>

                      {owned ? (
                        <button
                          type="button"
                          onClick={() => toggleFurnitureInHouse(item.id, house.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold shrink-0 cursor-pointer ${
                            placed
                              ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                        >
                          {placed ? 'Placed' : 'Place'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => buyFurniture(item.id, house.id)}
                          className="px-3 py-1.5 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] disabled:bg-white/10 disabled:text-slate-500 text-xs font-semibold text-white shrink-0 cursor-pointer"
                        >
                          {canAfford ? `Buy ${item.priceTokens} CR` : `${item.priceTokens} CR`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {tab === 'garage' && (
              <>
                <div className="p-3 rounded-lg bg-[#141A25] border border-white/10 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-slate-400">Parked in Attached Bay</div>
                    <div className="font-display font-bold text-base text-white">
                      {activeCar.brand} {activeCar.name}
                    </div>
                    <div className="text-xs text-amber-400 font-mono-tabular">
                      PI {activeCar.pi} · {activeCar.topSpeedKmh} km/h
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenGarageCustomise}
                    className="px-3 py-2 rounded-md bg-[#FF3B30] hover:bg-[#E02E24] text-xs font-semibold text-white cursor-pointer"
                  >
                    Customise
                  </button>
                </div>

                <div className="text-xs text-slate-400 pt-1">Owned Cars</div>
                <div className="space-y-1.5">
                  {save.ownedCarIds.map((id) => {
                    const car = PHASE2_CARS.find((c) => c.id === id);
                    if (!car) return null;
                    const equipped = save.selectedCarId === car.id;
                    return (
                      <button
                        key={car.id}
                        type="button"
                        onClick={() => selectCar(car.id)}
                        className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between cursor-pointer ${
                          equipped
                            ? 'bg-[#FF3B30]/14 border-[#FF3B30] text-white'
                            : 'bg-[#141A25] border-white/8 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <span className="text-xs font-semibold">
                          {car.brand} {car.name}
                        </span>
                        {equipped && <Check className="w-4 h-4 text-[#FF3B30]" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {tab === 'trophies' && (
              <div className="space-y-3">
                <div className="text-xs text-slate-400">
                  Trophies earned from Canyon Circuit events appear on the illuminated trophy shelf inside your home.
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg bg-[#141A25] border border-white/8">
                    <div className="text-slate-400">Gold Wins</div>
                    <div className="font-mono-tabular text-xl font-bold text-amber-400 mt-0.5">
                      {save.stats.wins}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#141A25] border border-white/8">
                    <div className="text-slate-400">Podium Trophies</div>
                    <div className="font-mono-tabular text-xl font-bold text-white mt-0.5">
                      {save.stats.podiums}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#141A25] border border-white/8">
                    <div className="text-slate-400">Races Completed</div>
                    <div className="font-mono-tabular text-xl font-bold text-white mt-0.5">
                      {save.stats.racesCompleted}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#141A25] border border-white/8">
                    <div className="text-slate-400">World Tokens</div>
                    <div className="font-mono-tabular text-xl font-bold text-white mt-0.5">
                      {save.collectedTokenIds.length} / 21
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'wardrobe' && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-white mb-1.5">
                    Suit & Helmet Style
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {WARDROBE_SUITS.map((suit) => {
                      const active = wardrobeSuitId === suit.id;
                      return (
                        <button
                          key={suit.id}
                          type="button"
                          onClick={() => setWardrobeSuitId(suit.id)}
                          className={`p-2 rounded-lg border text-left flex items-center gap-2 cursor-pointer ${
                            active
                              ? 'bg-[#FF3B30]/14 border-[#FF3B30] text-white'
                              : 'bg-[#141A25] border-white/8 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-xs shrink-0 border border-white/25"
                            style={{
                              backgroundColor:
                                suit.id === 'team-default'
                                  ? activeRacer.accentColor
                                  : suit.jacketColor,
                            }}
                          />
                          <span className="text-[11px] font-medium truncate">
                            {suit.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="h-px bg-white/10" />

                <div className="space-y-2">
                  <div className="text-xs text-slate-400">
                    Active Racer & Perk: {activeRacer.name}
                  </div>
                  {PHASE2_RACERS.map((r) => {
                    const selected = save.selectedRacerId === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => selectRacer(r.id)}
                        className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between cursor-pointer ${
                          selected
                            ? 'bg-[#FF3B30]/14 border-[#FF3B30]'
                            : 'bg-[#141A25] border-white/8 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: r.accentColor }}
                          />
                          <div>
                            <div className="text-xs font-semibold text-white">{r.name}</div>
                            <div className="text-[11px] text-amber-400">{r.perk.label}</div>
                          </div>
                        </div>
                        {selected && <Check className="w-4 h-4 text-[#FF3B30]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* Bottom Touch Controls (when drawer hidden) or Desktop Keyboard Prompt */}
      {!drawerOpen && showTouchControls ? (
        <MobileTouchPad mode="house_walk" onTouchInput={onTouchInput} />
      ) : (
        <div className="hidden md:flex justify-end">
          <div className="bg-[#0B0E14]/90 border border-white/10 rounded-lg px-3.5 py-2 text-xs text-slate-300">
            WASD Walk Inside Room · Esc or F Exit Outside
          </div>
        </div>
      )}
    </div>
  );
}
