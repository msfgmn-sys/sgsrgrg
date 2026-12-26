import {
  Atom,
  BookOpen,
  Brain,
  Briefcase,
  Calculator,
  Code2,
  Compass,
  Dna,
  FlaskConical,
  Globe2,
  Landmark,
  Languages,
  TrendingUp,
} from 'lucide-react';

interface SubjectIconProps {
  name: string;
  className?: string;
}

export function SubjectIcon({ name, className = 'w-5 h-5' }: SubjectIconProps) {
  switch (name) {
    case 'Calculator':
      return <Calculator className={className} />;
    case 'FlaskConical':
      return <FlaskConical className={className} />;
    case 'Languages':
      return <Languages className={className} />;
    case 'Globe2':
      return <Globe2 className={className} />;
    case 'Atom':
      return <Atom className={className} />;
    case 'Dna':
      return <Dna className={className} />;
    case 'Code2':
      return <Code2 className={className} />;
    case 'TrendingUp':
      return <TrendingUp className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'Landmark':
      return <Landmark className={className} />;
    case 'Brain':
      return <Brain className={className} />;
    case 'Compass':
      return <Compass className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}
