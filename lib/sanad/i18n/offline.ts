import type {Locale} from '../i18n';
const copy={
 words:['Vos mots','Your words','كلماتك'],
 title:['Vos mots restent avec vous','Your words stay with you','كلماتك تبقى معك'],
 intro:['Vous pouvez reprendre les brouillons chiffrés que vous avez choisi de garder sur cet appareil. Aucune connexion au compte ni aucun envoi ne se fait depuis cet espace.','Open encrypted drafts you chose to keep on this device. This space never signs into your account or sends anything.','يمكنك متابعة المسودات المشفرة التي اخترت حفظها على هذا الجهاز. لا تسجّل هذه المساحة الدخول إلى حسابك ولا ترسل شيئاً.'],
 setup:['Activez une première fois le coffre depuis votre compte en ligne. Votre phrase permet ensuite de retrouver les brouillons ici, même après une fermeture du navigateur.','Enable the vault once from your online account. Your phrase can then reopen drafts here, even after closing the browser.','فعّل الخزنة أول مرة من حسابك المتصل. تتيح عبارتك بعدها فتح المسودات هنا، حتى بعد إغلاق المتصفح.'],
 online:['Revenir à mon compte','Return to my account','العودة إلى حسابي'],
 exercises:['Ouvrir les pauses hors connexion','Open offline guided pauses','فتح الاستراحات دون اتصال'],
 newDraft:['Nouveau brouillon privé','New private draft','مسودة خاصة جديدة'],
 notSent:['Les modifications restent sur cet appareil. Pour les envoyer plus tard, reconnectez-vous, déverrouillez le coffre dans votre compte et choisissez « Reprendre ». Relisez avant d’enregistrer ou d’envoyer.','Changes stay on this device. To submit later, reconnect, unlock the vault in your account and choose Restore. Review before saving or sending.','تبقى التغييرات على هذا الجهاز. لإرسالها لاحقاً، اتصل وافتح الخزنة من حسابك واختر متابعة. راجعها قبل الحفظ أو الإرسال.'],
 keepEncrypted:['Conserver mes brouillons chiffrés sur cet appareil après la déconnexion','Keep my encrypted drafts on this device after signing out','الاحتفاظ بمسوداتي المشفرة على الجهاز بعد تسجيل الخروج'],
 logoutNote:['Par défaut, la déconnexion efface les brouillons de votre coffre sur cet appareil. Vos éléments enregistrés dans votre compte restent conservés.','Signing out clears this device’s draft vault by default. Items saved in your account are retained.','يمسح تسجيل الخروج خزنة المسودات من هذا الجهاز افتراضياً. تبقى العناصر المحفوظة في حسابك.'],
 discard:['Fermer les modifications non conservées ?','Close unsaved changes?','إغلاق التغييرات غير المحفوظة؟'],
} satisfies Record<string,readonly[string,string,string]>;
export type OfflineKey=keyof typeof copy;
export function offlineText(locale:Locale,key:OfflineKey){return copy[key][locale==='ar'?2:locale==='en'?1:0];}
