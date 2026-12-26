import type { ComponentType } from 'react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AnimalView } from '@/herd/animal-view';
import { useAddressParam } from '@/lib/use-address-param';

import { CycleTab } from './cycle/CycleTab';
import { FamilyTab } from './family/FamilyTab';
import { HistoryTab } from './history/HistoryTab';
import { OffspringTab } from './offspring/OffspringTab';

interface ProfileTab {
  /** How the address says it. */
  readonly value: string;
  readonly label: string;
  /** Only for a female that breeds: not for a male, nor for a calf still nursing. */
  readonly isForBreeding: boolean;
  readonly Content: ComponentType<{ readonly animal: AnimalView }>;
}

const TABS: readonly ProfileTab[] = [
  { value: 'cycle', label: 'Ciclo', isForBreeding: true, Content: CycleTab },
  { value: 'offspring', label: 'Crias', isForBreeding: true, Content: OffspringTab },
  { value: 'family', label: 'Família', isForBreeding: false, Content: FamilyTab },
  { value: 'history', label: 'Histórico', isForBreeding: false, Content: HistoryTab },
];

export function ProfileTabs({ animal }: { readonly animal: AnimalView }) {
  const [chosen, setChosen] = useAddressParam('tab');
  const breeds = animal.records.animal.sex === 'F' && !animal.isNursing;
  const tabs = TABS.filter(({ isForBreeding }) => breeds || !isForBreeding);
  const current = tabs.find(({ value }) => value === chosen) ?? tabs[0];
  if (!current) return null;
  return (
    <Tabs value={current.value} onValueChange={setChosen} className="flex flex-col gap-4.5">
      <TabsList aria-label="Sobre o animal">
        {tabs.map(({ value, label }) => (
          <TabsTrigger key={value} value={value}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value={current.value}>
        <current.Content animal={animal} />
      </TabsContent>
    </Tabs>
  );
}
