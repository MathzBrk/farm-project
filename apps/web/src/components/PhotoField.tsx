import { cn } from 'cn';
import { Camera, Images, type LucideIcon } from 'lucide-react';
import { use, useCallback, useState } from 'react';

import { useHerd } from '@/herd/herd-context';
import { newId } from '@/lib/new-id';
import { type PhotoFiles, preparePhoto } from '@/lib/reduce-image';

import { CowDrawing } from './CowDrawing';
import { PhotoPreparing } from './photo-preparing';
import { Button } from './ui/button';

/** A photo not saved yet. */
export interface ChosenPhoto {
  readonly id: string;
  readonly files: PhotoFiles;
  /** Taken now, so its day is known. One from the gallery can be of any day. */
  readonly isFromCamera: boolean;
}

interface PhotoFieldProps {
  readonly legend: string;
  /** The only question of a step: a drawing holds the place of the photo. */
  readonly large?: boolean;
  readonly value: ChosenPhoto | null;
  readonly onChange: (photo: ChosenPhoto) => void;
}

/**
 * Takes a photo now or picks one that is already on the phone, and shows it before saving. Not
 * there at all while the app goes without photos.
 */
export function PhotoField({ legend, large = false, value, onChange }: PhotoFieldProps) {
  const { takesPhotos } = useHerd();
  const { hasFailed, choose } = useChoice(onChange);
  if (!takesPhotos) return null;
  return (
    <fieldset>
      <legend
        className={cn(
          'mb-3.5',
          large ? 'pt-2 text-6xl font-bold tracking-tight' : 'text-xl font-semibold',
        )}
      >
        {legend}
      </legend>
      <div className="flex flex-col gap-2.5">
        {large && <LargeIntro hasPhoto={value !== null} />}
        {value && <Preview file={value.files.full} />}
        {hasFailed && <CannotOpen />}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2.5">
          <PhotoButton
            label={value ? 'Tirar outra' : 'Tirar foto'}
            icon={Camera}
            filled={large && !value}
            fromCamera
            onChoose={choose}
          />
          <PhotoButton label="Da galeria" icon={Images} fromCamera={false} onChoose={choose} />
        </div>
      </div>
    </fieldset>
  );
}

const LargeIntro = ({ hasPhoto }: { readonly hasPhoto: boolean }) => (
  <>
    <p className="-mt-2 pb-1 text-lg text-muted-foreground">
      Tire na hora ou escolha uma que já está no celular.
    </p>
    {!hasPhoto && <CowDrawing aria-hidden className="h-62.5 w-full rounded-xl object-cover" />}
  </>
);

const CannotOpen = () => (
  <p role="alert" className="text-lg font-semibold text-destructive-foreground">
    Não deu para abrir essa foto. Escolha outra.
  </p>
);

/** Prepares the photo at once: it is known now if it opens, and saving does not wait for it. */
function useChoice(onChange: PhotoFieldProps['onChange']) {
  const setIsPreparing = use(PhotoPreparing);
  const [hasFailed, setHasFailed] = useState(false);
  const choose = async (file: File, isFromCamera: boolean) => {
    setHasFailed(false);
    setIsPreparing(true);
    const files = await preparePhoto(file);
    setIsPreparing(false);
    if (files) onChange({ id: newId(), files, isFromCamera });
    else setHasFailed(true);
  };
  return { hasFailed, choose };
}

function Preview({ file }: { readonly file: Blob }) {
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
  /** The main action of a step. */
  readonly filled?: boolean;
  readonly fromCamera: boolean;
  readonly onChoose: (file: File, isFromCamera: boolean) => Promise<void>;
}

function PhotoButton(props: PhotoButtonProps) {
  const { label, icon: Icon, filled = false, fromCamera, onChoose } = props;
  return (
    <Button
      asChild
      variant={filled ? 'default' : 'outline'}
      className={cn(
        'relative min-h-15 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
        // The button is a label, so only the input inside it can be disabled.
        'has-disabled:pointer-events-none has-disabled:bg-border has-disabled:text-muted-foreground',
        !filled && 'border-dashed border-primary bg-[#fafafa] text-soft-foreground',
      )}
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
            if (file) void onChoose(file, fromCamera);
            // Choosing the same photo again must count as a new choice.
            event.target.value = '';
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </Button>
  );
}
