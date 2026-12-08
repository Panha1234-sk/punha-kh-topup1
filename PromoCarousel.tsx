import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PROMO_BANNERS, type GameId, type Lang, type PromoBanner } from '../data/catalog';

interface PromoCarouselProps {
  lang: Lang;
  banners?: PromoBanner[];
  onSelectGame: (gameId: GameId) => void;
}

export function PromoCarousel({ lang, banners, onSelectGame }: PromoCarouselProps) {
  const slides = banners && banners.length > 0 ? banners : PROMO_BANNERS;
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, slides.length]);

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <section
      aria-label={lang === 'km' ? 'ផ្ទាំងពាណិជ្ជកម្មប្រម៉ូសិន' : 'Promotional Banners'}
      className="pt-6 pb-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#131A26] aspect-video">
          <div
            className="flex h-full w-full transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          >
            {slides.map((banner) => (
              <button
                key={banner.id}
                type="button"
                onClick={() => {
                  if (banner.targetGameId) {
                    onSelectGame(banner.targetGameId);
                  }
                }}
                aria-label={lang === 'km' ? banner.altKm : banner.altEn}
                className="relative h-full w-full shrink-0 cursor-pointer focus-visible:outline-none"
              >
                <img
                  src={banner.image}
                  alt={lang === 'km' ? banner.altKm : banner.altEn}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center"
                />
              </button>
            ))}
          </div>

          {/* Prev / Next Controls */}
          <button
            type="button"
            onClick={goPrev}
            aria-label={lang === 'km' ? 'ផ្ទាំងមុន' : 'Previous banner'}
            className="absolute left-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white border border-white/15 backdrop-blur-xs transition-colors hover:bg-black/80 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={goNext}
            aria-label={lang === 'km' ? 'ផ្ទាំងបន្ទាប់' : 'Next banner'}
            className="absolute right-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white border border-white/15 backdrop-blur-xs transition-colors hover:bg-black/80 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Slide Navigation Indicators */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 backdrop-blur-xs">
            {slides.map((banner, idx) => (
              <button
                key={banner.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Slide ${idx + 1}`}
                aria-current={idx === activeIndex ? 'true' : undefined}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === activeIndex
                    ? 'w-6 bg-[#38BDF8]'
                    : 'w-2 bg-white/50 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
