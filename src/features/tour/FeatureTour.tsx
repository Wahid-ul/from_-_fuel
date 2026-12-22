import { useState, useEffect, useRef } from "react";
import { ArrowRight, Sparkles, X } from "lucide-react";
import type { ExperienceMode, FeatureTourPosition, FeatureTourStep } from "../../types";

export function featureTourStepsFor(mode: ExperienceMode): FeatureTourStep[] {
  const movementStep: FeatureTourStep = mode === "training"
    ? {
      target: "tour-movement",
      title: "Log your strength workout",
      description: "Track each exercise, sets, reps, lifted weight, and time. The AI estimate is approximate; saving it offsets net calories, not macros.",
    }
    : {
      target: "tour-movement",
      title: "Track everyday movement",
      description: "Log walks, cycling, chores, and other activities. Duration and optional weight help estimate calories, which offset net calories only.",
    };

  return [
    {
      target: "tour-calories",
      title: "Understand your calorie balance",
      description: "Eaten calories come from meals. Activity estimates reduce net calories; the remaining amount compares net calories with your daily goal.",
    },
    {
      target: "tour-macros",
      title: "Your macros are food-based",
      description: "Protein, carbs, and fat progress comes from logged food. Exercise does not subtract from macro totals. Use Full breakdown for the Nutrition view.",
    },
    {
      target: "tour-photo",
      title: "Get calories and macros from a meal photo",
      description: "Use Log a meal for manual entry, or choose Upload photo for an estimate. A JPEG, PNG, or WebP under 10 MB fills in the meal name, calories, protein, carbs, and fat. Review or edit the approximate values, then save. The Overview photo shortcut saves its estimate directly.",
    },
    {
      target: "tour-meals",
      title: "See how saved meals add up",
      description: "Each saved meal contributes its calories and macros to today's totals. Meal logs and uploaded photos are automatically removed after 3 days.",
    },
    movementStep,
    ...(mode === "training" ? [{
      target: "tour-day-mode",
      title: "Choose a gym day or a rest day",
      description: "This switch changes the Training plan for today. Rest days are optional recovery; you do not need to compensate for food with exercise.",
    }] : []),
    {
      target: "tour-goals",
      title: "Personalize your targets",
      description: "Edit your daily calorie, protein, carb, and fat goals any time. Targets are guidance, not medical advice.",
    },
    {
      target: "tour-profile",
      title: "Update your profile and mode",
      description: "Open your profile from the user icon to update health details, review three-day progress, or change between Training and Everyday modes.",
    },
    {
      target: "tour-privacy",
      title: "Your logs are temporary",
      description: "Meals, activity records, workout details, and meal photos are set to expire after 3 days.",
    },
  ];
}

export function FeatureTour({ stepIndex, mode, onSkip, onNext }: {
  stepIndex: number;
  mode: ExperienceMode;
  onSkip: () => void;
  onNext: () => void;
}) {
  const [position, setPosition] = useState<FeatureTourPosition | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const steps = featureTourStepsFor(mode);
  const step = steps[stepIndex] ?? steps[0];

  useEffect(() => {
    let frame = 0;
    let timer = 0;

    function measure() {
      const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${step.target}"]`));
      const target = candidates.find((candidate) => {
        const bounds = candidate.getBoundingClientRect();
        return bounds.width > 0 && bounds.height > 0 && getComputedStyle(candidate).visibility !== "hidden";
      });
      if (!target) {
        setPosition({
          top: Math.max(16, (window.innerHeight - 230) / 2),
          left: 16,
          arrowLeft: 32,
          side: "above",
          spotlight: null,
        });
        return;
      }

      const bounds = target.getBoundingClientRect();
      const cardWidth = cardRef.current?.getBoundingClientRect().width ?? Math.min(380, window.innerWidth - 32);
      const cardHeight = cardRef.current?.getBoundingClientRect().height ?? 230;
      const gap = 18;
      const margin = 16;
      const left = Math.max(margin, Math.min(
        bounds.left + bounds.width / 2 - cardWidth / 2,
        window.innerWidth - cardWidth - margin,
      ));
      const roomBelow = window.innerHeight - bounds.bottom;
      const roomAbove = bounds.top;
      const placeBelow = roomBelow >= cardHeight + gap + margin || roomBelow >= roomAbove;
      const rawTop = placeBelow ? bounds.bottom + gap : bounds.top - cardHeight - gap;
      const top = Math.max(margin, Math.min(rawTop, window.innerHeight - cardHeight - margin));

      setPosition({
        top,
        left,
        arrowLeft: Math.max(20, Math.min(bounds.left + bounds.width / 2 - left, cardWidth - 20)),
        side: placeBelow ? "above" : "below",
        spotlight: {
          top: Math.max(8, bounds.top - 8),
          left: Math.max(8, bounds.left - 8),
          width: Math.min(bounds.width + 16, window.innerWidth - Math.max(8, bounds.left - 8)),
          height: Math.min(bounds.height + 16, window.innerHeight - Math.max(8, bounds.top - 8)),
        },
      });
    }

    function scheduleMeasure() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    }

    const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${step.target}"]`));
    const target = candidates.find((candidate) => candidate.getBoundingClientRect().width > 0);
    target?.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    scheduleMeasure();
    timer = window.setTimeout(scheduleMeasure, 300);
    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("scroll", scheduleMeasure, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("scroll", scheduleMeasure, true);
    };
  }, [mode, step.target]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onSkip();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onSkip]);

  return <>
    <div className="feature-tour-backdrop" aria-hidden="true" />
    {position?.spotlight && <div
      className="feature-tour-spotlight"
      aria-hidden="true"
      style={{
        top: position.spotlight.top,
        left: position.spotlight.left,
        width: position.spotlight.width,
        height: position.spotlight.height,
      }}
    />}
    <section
      ref={cardRef}
      className={`feature-tour-card${position ? " positioned" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="feature-tour-title"
      aria-describedby="feature-tour-description"
      data-arrow={position?.side ?? "above"}
      style={position ? {
        top: position.top,
        left: position.left,
        "--tour-arrow-left": `${position.arrowLeft}px`,
      } as React.CSSProperties : undefined}
    >
      <div className="feature-tour-topline">
        <span className="feature-tour-icon"><Sparkles size={16} /></span>
        <span>QUICK TOUR · {stepIndex + 1} OF {steps.length}</span>
        <button className="feature-tour-close" type="button" aria-label="Skip guide" onClick={onSkip}><X size={17} /></button>
      </div>
      <div className="feature-tour-progress" aria-hidden="true">
        {steps.map((tourStep, index) => <span className={index <= stepIndex ? "active" : ""} key={tourStep.target} />)}
      </div>
      <h2 id="feature-tour-title">{step.title}</h2>
      <p id="feature-tour-description">{step.description}</p>
      {step.target === "tour-photo" && <div className="feature-tour-nutrition">
        <div className="section-kicker">PHOTO ESTIMATE PREFILLS</div>
        <div className="feature-tour-nutrition-grid">
          <span>Calories<small>kcal</small></span>
          <span>Protein<small>g</small></span>
          <span>Carbs<small>g</small></span>
          <span>Fat<small>g</small></span>
        </div>
        <div className="feature-tour-photo-flow">Choose image <ArrowRight size={12} /> Review values <ArrowRight size={12} /> Save meal</div>
      </div>}
      <div className="feature-tour-actions">
        <button className="feature-tour-skip" type="button" onClick={onSkip}>Skip guide</button>
        <button className="button button-dark" type="button" onClick={onNext}>
          {stepIndex === steps.length - 1 ? "Done" : "Next"} <ArrowRight size={15} />
        </button>
      </div>
    </section>
  </>;
}
