'use client';

import { motion, useReducedMotion } from 'framer-motion';

export default function SalesTemplate({ children }: { children: React.ReactNode }) {
  const reduceMotion = useReducedMotion();
  return <motion.div initial={{ opacity: reduceMotion ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ duration: reduceMotion ? 0 : 0.18 }}>{children}</motion.div>;
}
