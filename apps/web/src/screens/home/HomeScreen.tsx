import { APP_NAME } from '@/app-name';

export function HomeScreen() {
  return (
    <div className="p-5">
      <h1 className="text-7xl font-bold">{APP_NAME}</h1>
      <p className="text-muted-foreground">Controle do rebanho da família.</p>
    </div>
  );
}
