import Icon from "./Icons";

export default function PrivacyBanner() {
  return (
    <div className="flex items-start gap-3 rounded-xl border-2 border-gold/40 bg-gold-soft px-4 py-3" role="note">
      <Icon name="lock" className="mt-0.5 h-6 w-6 shrink-0 text-gold" />
      <p>
        <strong>For student privacy,</strong> please do not paste student names, IDs, or confidential records.
      </p>
    </div>
  );
}
