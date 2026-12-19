'use client';

import { useEffect, useRef, useState, type JSX, type RefObject } from 'react';
import { lookupGenderSuggestion } from '@/app/actions/gender-suggestion';
import { resolveGender, type Gender } from '@/lib/crm/gender/resolve';
import { GenderButtons } from './gender-buttons';

interface Props {
  value: string | null | undefined;
  firstNames?: string | null | undefined;
  curp?: string | null | undefined;
  documentGender?: string | null | undefined;
  documentConflict?: boolean | undefined;
  disabled?: boolean | undefined;
  allowRemote?: boolean | undefined;
  suppressHint?: boolean | undefined;
  onChange: (value: Gender | null) => void;
}

function resolveLocalHint(props: Props): ReturnType<typeof resolveGender> | null {
  if (props.disabled === true || props.suppressHint === true || props.documentConflict === true)
    return null;
  const documentGender = props.documentGender ?? '';
  return resolveGender({
    firstNames: props.firstNames ?? null,
    curp: props.curp ?? null,
    storedGender: props.value ?? null,
    ineGender: documentGender !== '' ? { value: documentGender, status: 'leido' } : null,
  });
}

function useRemoteGender(
  group: RefObject<HTMLSpanElement | null>,
  name: string | null,
): Gender | null {
  const [remote, setRemote] = useState<{ name: string; gender: Gender | null }>();
  useEffect(() => {
    const element = group.current;
    if (name === null || element === null || typeof IntersectionObserver === 'undefined') return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (entry?.isIntersecting !== true) return;
      timer = setTimeout(() => {
        observer.disconnect();
        void lookupGenderSuggestion(name)
          .then((gender) => {
            if (active) setRemote({ name, gender });
          })
          .catch(() => {
            /* Manual selection stays available if the connection drops. */
          });
      }, 350);
    });
    observer.observe(element);
    return () => {
      active = false;
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [group, name]);
  return remote?.name === name ? remote.gender : null;
}

/** Only a visible editable control may ask the optional remote provider. */
export function GenderSelector(props: Props): JSX.Element {
  const group = useRef<HTMLSpanElement>(null);
  const result = resolveLocalHint(props);
  const name = props.allowRemote !== false && result?.kind === 'remote' ? result.name : null;
  const remoteGender = useRemoteGender(group, name);
  const hint = result?.kind === 'suggestion' ? result.gender : remoteGender;
  return (
    <GenderButtons
      groupRef={group}
      value={props.value}
      hint={hint}
      disabled={props.disabled}
      onChange={props.onChange}
    />
  );
}
