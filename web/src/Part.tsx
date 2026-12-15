import type {ReactNode} from 'react';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';

export const Intro = ({title, intro}: {title: string; intro: string}) => (
  <VStack gap={2}>
    <Heading level={2} textWrap="balance">{title}</Heading>
    <Text as="p" display="block" color="secondary" textWrap="pretty" className="measure">{intro}</Text>
  </VStack>
);

type Props = {id?: string; title: string; intro: string; children: ReactNode};

export function Part({id, title, intro, children}: Props) {
  return (
    <VStack as="section" id={id} className="part" gap={5}>
      <Intro title={title} intro={intro} />
      {children}
    </VStack>
  );
}
