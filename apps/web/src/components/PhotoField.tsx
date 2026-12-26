import { Camera, Images, type LucideIcon } from 'lucide-react';
import { useCallback } from 'react';

import { newId } from '@/lib/new-id';

import { Button } from './ui/button';

/** A photo not saved yet. */
export interface ChosenPhoto {
  readonly id: string;
  readonly file: File;
  /** Taken now, so its day is known. One from the gallery can be of any day. */
  readonly isFromCamera: boolean;
}

interface PhotoFieldProps {
  readonly legend: string;
  readonly value: ChosenPhoto | null;
  readonly onChange: (photo: ChosenPhoto) => void;
}

/** Takes a photo now or picks one that is already on the phone, and shows it before saving. */
export function PhotoField({ legend, value, onChange }: PhotoFieldProps) {
  const choose = (file: File, isFromCamera: boolean) => {
    onChange({ id: newId(), file, isFromCamera });
  };
  return (
    <fieldset>
      <legend className="mb-3.5 text-xl font-semibold">{legend}</legend>
      <div className="flex flex-col gap-2.5">
        {value && <Preview file={value.file} />}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2.5">
          <PhotoButton
            label={value ? 'Tirar outra' : 'Tirar foto'}
            icon={Camera}
            fromCamera
            onChoose={choose}
          />
          <PhotoButton label="Da galeria" icon={Images} fromCamera={false} onChoose={choose} />
        </div>
      </div>
    </fieldset>
  );
}

function Preview({ file }: { readonly file: File }) {
  // The browser keeps the file in memory until its address is released.
  const show = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => {
        URL.revokeObjectURL(url);
      };
    },
    [file],
  );
  return <img ref={show} alt="Foto escolhida" className="h-62.5 w-full rounded-xl object-cover" />;
}

interface PhotoButtonProps {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly fromCamera: boolean;
  readonly onChoose: (file: File, isFromCamera: boolean) => void;
}

function PhotoButton({ label, icon: Icon, fromCamera, onChoose }: PhotoButtonProps) {
  return (
    <Button
      asChild
      variant="outline"
      className="relative min-h-15 border-dashed border-primary bg-[#fafafa] text-soft-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
    >
      <label>
        <Icon aria-hidden />
        {label}
        <input
          type="file"
          accept="image/*"
          {...(fromCamera && { capture: 'environment' })}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onChoose(file, fromCamera);
            // Choosing the same photo again must count as a new choice.
            event.target.value = '';
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </Button>
  );
}
