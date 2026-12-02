/** Decorative CSS stars. The homepage scene controls pause and reduced motion. */

// Pre-defined star positions and animation params (seed = deterministic, no Math.random on render)
const STARS = [
  { x: 8,  y: 15, r: 1.5,  dur: 6.1,  delay: 0,    drift: 4  },
  { x: 18, y: 55, r: 1.0,  dur: 8.3,  delay: 1.1,  drift: 3  },
  { x: 25, y: 30, r: 1.2,  dur: 5.7,  delay: 2.4,  drift: 5  },
  { x: 35, y: 72, r: 0.8,  dur: 9.2,  delay: 0.6,  drift: 6  },
  { x: 42, y: 20, r: 1.0,  dur: 7.4,  delay: 3.1,  drift: 3  },
  { x: 55, y: 65, r: 1.3,  dur: 6.8,  delay: 1.8,  drift: 4  },
  { x: 62, y: 40, r: 0.9,  dur: 10.1, delay: 0.3,  drift: 7  },
  { x: 70, y: 18, r: 1.1,  dur: 5.3,  delay: 4.2,  drift: 3  },
  { x: 78, y: 58, r: 0.7,  dur: 8.9,  delay: 2.7,  drift: 5  },
  { x: 85, y: 35, r: 1.4,  dur: 7.1,  delay: 0.9,  drift: 4  },
  { x: 92, y: 75, r: 1.0,  dur: 6.5,  delay: 3.6,  drift: 6  },
  { x: 50, y: 10, r: 1.6,  dur: 9.7,  delay: 1.5,  drift: 2  },
  { x: 15, y: 85, r: 0.8,  dur: 7.8,  delay: 5.0,  drift: 5  },
  { x: 90, y: 10, r: 1.2,  dur: 5.9,  delay: 2.2,  drift: 3  },
  { x: 30, y: 90, r: 0.9,  dur: 11.0, delay: 0.7,  drift: 4  },
] as const;

export default function StarField() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        zIndex: 0,
      }}
    >
      {STARS.map((s, i) => {
        const isAmber = i % 3 === 0;
        const color = isAmber ? 'rgba(245,158,11,' : 'rgba(139,92,246,';
        return (
          <span
            key={i}
            className="gs-star"
            style={{
              position: 'absolute',
              left: `${s.x}%`,
              top: `${s.y}%`,
              width: `${s.r * 2}px`,
              height: `${s.r * 2}px`,
              borderRadius: '50%',
              background: `${color}0.8)`,
              boxShadow: `0 0 ${s.r * 3}px ${s.r}px ${color}0.4)`,
              animationName: 'starDrift, starTwinkle',
              animationDuration: `${s.drift * 3}s, ${s.dur}s`,
              animationDelay: `${s.delay}s, ${s.delay}s`,
              animationTimingFunction: 'ease-in-out, ease-in-out',
              animationIterationCount: 'infinite, infinite',
              animationDirection: 'alternate, alternate',
            }}
          />
        );
      })}
    </div>
  );
}
