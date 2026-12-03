// The page remains fully readable if JavaScript or the animation library is unavailable.
if (window.gsap && window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
  const motion = gsap.matchMedia();
  motion.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.from(".hero-content > .eyebrow, .hero-content > h1, .hero-lead, .hero-actions", {
      opacity: 0, y: 14, duration: 0.55, stagger: 0.06, ease: "power2.out", clearProps: "all"
    });
    document.querySelectorAll(".reveal").forEach((element) => {
      gsap.from(element, { y: 22, duration: 0.65, ease: "power2.out",
        scrollTrigger: { trigger: element, start: "top 92%", once: true } });
    });
    if (!CSS.supports("(animation-timeline: scroll()) and (animation-range: 0% 100%)")) {
      gsap.to(".hero-stage", { y: -75, scale: 0.9, opacity: 0.55, ease: "none",
        scrollTrigger: { trigger: ".hero-stage", start: "bottom bottom", end: "bottom top", scrub: true } });
    }
  });
}
