/** The three drawn icons of the home page's steps. The wobble is in the paths, not in a filter. */
const SPARK = 'fill-accent stroke-none';

export default function StepIcon({ name }: { name: 'pick' | 'preview' | 'save' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      className="size-8 shrink-0 fill-none stroke-current stroke-[1.9] [stroke-linecap:round] [stroke-linejoin:round] desk:size-7"
    >
      {name === 'pick' && (
        <>
          <path d="M4.4 7.2Q12.2 7.3 20.9 7.2Q20.6 16.9 21.5 28Q13.1 27.6 4 27.4Q4.7 18 4.4 7.2Z" transform="rotate(-10 12 18)" />
          <path
            d="M11.7 6.3Q20.8 6 28.6 6.3Q29.6 16.9 29 26.6Q20.4 26.2 12.1 25.1Q11.3 15.5 11.7 6.3Z"
            transform="rotate(7 20 16)"
            className="fill-cream/15"
          />
          <path d="M27 2.6Q27.4 5.6 30.4 6Q27.4 6.4 27 9.4Q26.6 6.4 23.6 6Q26.6 5.6 27 2.6Z" className={SPARK} />
        </>
      )}
      {name === 'preview' && (
        <>
          <circle cx="16" cy="16" r="12" />
          <path d="M13 10.8v10.4l8.4-5.2z" className="fill-accent stroke-[1.4]" />
        </>
      )}
      {name === 'save' && (
        <>
          <path d="M16 4v14M10.5 12.8 16 18.3l5.5-5.5M5 19v6.5A1.8 1.8 0 0 0 6.8 27.3h18.4a1.8 1.8 0 0 0 1.8-1.8V19" />
          <path d="M26 3.8Q26.4 6.6 29.2 7Q26.4 7.4 26 10.2Q25.6 7.4 22.8 7Q25.6 6.6 26 3.8Z" className={SPARK} />
        </>
      )}
    </svg>
  );
}
