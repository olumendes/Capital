import { useRef, useState } from 'react';
import { Download, Upload, ShieldCheck } from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

const PREFIXES = ['capital_', 'budget_', 'theme'];
function collect() {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && PREFIXES.some((p) => key.startsWith(p)) && key !== 'auth-token') {
      const value = localStorage.getItem(key);
      if (value !== null) data[key] = value;
    }
  }
  return data;
}
export default function DataBackupCard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const exportBackup = () => {
    const blob = new Blob([JSON.stringify({ app: 'Capital', version: 1, exportedAt: new Date().toISOString(), data: collect() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `capital-backup-${new Date().toISOString().slice(0,10)}.json`; a.click();
    URL.revokeObjectURL(url); setMessage('Backup exportado.');
  };
  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.app !== 'Capital' || !parsed.data) throw new Error('invalid');
      Object.entries(parsed.data).forEach(([key, value]) => {
        if (PREFIXES.some((p) => key.startsWith(p)) && typeof value === 'string') localStorage.setItem(key, value);
      });
      setMessage('Backup restaurado. Recarregando…');
      setTimeout(() => window.location.reload(), 600);
    } catch { setMessage('Arquivo de backup inválido.'); }
  };
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-5 w-5 text-primary" /> Backup dos seus dados</CardTitle></CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={exportBackup}><Download className="mr-2 h-4 w-4" />Exportar backup</Button>
        <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}><Upload className="mr-2 h-4 w-4" />Restaurar backup</Button>
        <input ref={inputRef} type="file" accept="application/json" className="hidden" onChange={(e) => importBackup(e.target.files?.[0])} />
        <span className="text-xs text-muted-foreground">{message || 'Transações manuais, objetivos, investimentos, divisão, agenda e preferências salvos neste aparelho.'}</span>
      </CardContent>
    </Card>
  );
}
