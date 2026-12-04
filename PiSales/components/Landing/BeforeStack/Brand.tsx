import Image from "next/image";

export default function Brand({
  priority = false,
  mark = false,
}: {
  priority?: boolean;
  mark?: boolean;
}) {
  if (mark) {
    return (
      <Image
        src="/brand/beforestack-mark.png"
        alt="BeforeStack"
        width={36}
        height={36}
        className="shrink-0"
        priority={priority}
      />
    );
  }

  return (
    <span className="bs-brand">
      <Image
        src="/brand/beforestack-logo.png"
        alt="BeforeStack"
        width={1672}
        height={941}
        sizes="(max-width: 480px) 105px, 181px"
        priority={priority}
      />
    </span>
  );
}
