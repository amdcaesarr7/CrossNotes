import { Link } from 'wouter';
import { LogIn } from 'lucide-react';

export default function LoginPrompt({ title, message }: { title: string; message: string }) {
  return (
    <div className="clay-card w-full p-5 flex flex-col items-center gap-3 text-center" role="status">
      <p className="text-lg font-black">{title}</p>
      <p className="text-sm">{message}</p>
      <Link href="/auth" className="clay-btn px-6 py-3 inline-flex items-center gap-2">
        <LogIn size={18} /> Log in
      </Link>
    </div>
  );
}
