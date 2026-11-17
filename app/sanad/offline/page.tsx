import type {Metadata} from 'next';
import {OfflineDrafts} from '@/components/sanad/OfflineDrafts';
import '../sanad.css';
import '../master.css';
export const dynamic='force-static';
export const metadata:Metadata={title:'MindCare Aftercare · Brouillons sur cet appareil',robots:{index:false,follow:false}};
export default function OfflinePage(){return <OfflineDrafts/>;}
