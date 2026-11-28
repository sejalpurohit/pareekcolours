import Image from 'next/image';

export function Brand() {
  return <div className="brand">
    <Image
      className="brand-logo"
      src="/icons/pareek-logo.png"
      width={936}
      height={276}
      alt="Pareek Colours"
      unoptimized
      loading="eager"
    />
  </div>;
}

export function Avatar({ name }: { name: string }) {
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return <span className="avatar" aria-hidden="true">{initials}</span>;
}
