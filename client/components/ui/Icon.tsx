import React from 'react';
import {
  DollarSign,
  BarChart2,
  Bug,
  TrendingUp,
  Coffee,
  Truck,
  Home,
  Heart,
  Book,
  Film,
  ShoppingCart,
  Wrench,
  Briefcase,
  Monitor,
  Target,
  Gamepad,
  Dumbbell,
  Palette,
  Smartphone,
  Pill,
} from 'lucide-react';

type IconProps = {
  name?: string | null;
  size?: number;
  className?: string;
};

const Icon: React.FC<IconProps> = ({ name, size = 18, className }) => {
  if (!name) return <DollarSign size={size} className={className} />;

  const key = name.toString();

  switch (key) {
    case 'dollar-sign':
      return <DollarSign size={size} className={className} />;
    case 'bar-chart':
      return <BarChart2 size={size} className={className} />;
    case 'bug':
      return <Bug size={size} className={className} />;
    case 'trending-up':
      return <TrendingUp size={size} className={className} />;
    case 'coffee':
      return <Coffee size={size} className={className} />;
    case 'truck':
      return <Truck size={size} className={className} />;
    case 'home':
      return <Home size={size} className={className} />;
    case 'heart':
      return <Heart size={size} className={className} />;
    case 'book':
      return <Book size={size} className={className} />;
    case 'film':
      return <Film size={size} className={className} />;
    case 'shopping-cart':
      return <ShoppingCart size={size} className={className} />;
    case 'tool':
      return <Wrench size={size} className={className} />;
    case 'briefcase':
      return <Briefcase size={size} className={className} />;
    case 'monitor':
      return <Monitor size={size} className={className} />;
    case 'target':
      return <Target size={size} className={className} />;
    case 'gamepad':
      return <Gamepad size={size} className={className} />;
    case 'dumbbell':
      return <Dumbbell size={size} className={className} />;
    case 'palette':
      return <Palette size={size} className={className} />;
    case 'smartphone':
      return <Smartphone size={size} className={className} />;
    case 'suitcase':
      return <Briefcase size={size} className={className} />;
    case 'pill':
      return <Pill size={size} className={className} />;
    default:
      return <DollarSign size={size} className={className} />;
  }
};

export default Icon;
