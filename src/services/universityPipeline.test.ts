import { describe, expect, it } from 'vitest';
import {
  sanitizePathComponent,
  isCompletedDownload,
  buildUniversityStoragePath,
  generateDispensaBundle,
} from './universityPipeline';

describe('University Pipeline & Help Memoria Storage Engine', () => {
  describe('sanitizePathComponent (Path Traversal Prevention)', () => {
    it('strips directory traversal and path separators safely', () => {
      expect(sanitizePathComponent('../../Secret/Passwords')).toBe('Secret-Passwords');
      expect(sanitizePathComponent('Fisica/Meccanica\\Quantistica')).toBe('Fisica-Meccanica-Quantistica');
      expect(sanitizePathComponent('Materia: "Importante"?')).toBe('Materia Importante');
    });
  });

  describe('isCompletedDownload (Filter Partial Downloads)', () => {
    it('rejects incomplete in-progress browser downloads', () => {
      expect(isCompletedDownload('dispensa_fisica.pdf.crdownload')).toBe(false);
      expect(isCompletedDownload('lezione_chimica.pptx.download')).toBe(false);
      expect(isCompletedDownload('esercizi.zip.part')).toBe(false);
      expect(isCompletedDownload('temp_data.tmp')).toBe(false);
    });

    it('accepts completed academic documents and archives', () => {
      expect(isCompletedDownload('Cinematica_Vettori.pdf')).toBe(true);
      expect(isCompletedDownload('Appunti_Analisi_1.docx')).toBe(true);
      expect(isCompletedDownload('Slide_Lezione_3.pptx')).toBe(true);
      expect(isCompletedDownload('dispensa.md')).toBe(true);
      expect(isCompletedDownload('pacchetto_studio.zip')).toBe(true);
    });
  });

  describe('buildUniversityStoragePath (Hierarchical Structure)', () => {
    it('constructs standard hierarchical tree: UNI > Anno > Semestre > Materia', () => {
      const folder = buildUniversityStoragePath('Anno 1', 'Semestre 2', 'Fisica 1');
      expect(folder).toBe('~/Documents/UNI/Anno 1/Semestre 2/Fisica 1');

      const fullFile = buildUniversityStoragePath(
        'Anno 2',
        'Semestre 1',
        'Analisi 2',
        'Integrali_Doppi.html',
      );
      expect(fullFile).toBe('~/Documents/UNI/Anno 2/Semestre 1/Analisi 2/Integrali_Doppi.html');
    });
  });

  describe('generateDispensaBundle (Zero-Presunzioni Didactics)', () => {
    it('generates rich bundle with LaTeX, SI units and Exam Trap warnings', () => {
      const bundle = generateDispensaBundle({
        anno: 'Anno 1',
        semestre: 'Semestre 1',
        materia: 'Fisica Generale',
        argomento: 'Moto Rettilineo Accelerato',
      });

      expect(bundle.targetFolder).toBe('~/Documents/UNI/Anno 1/Semestre 1/Fisica Generale');
      expect(bundle.htmlPath).toContain('Moto_Rettilineo_Accelerato.html');
      expect(bundle.mdPath).toContain('Moto_Rettilineo_Accelerato.md');

      // Verifica contenuti conformi a Zero-Presunzioni
      expect(bundle.mdContent).toContain('Trappola d\'Esame');
      expect(bundle.mdContent).toContain('[\\text{m/s}^2]');
      expect(bundle.htmlContent).toContain('card');
      expect(bundle.htmlContent).toContain('trap-box');
    });
  });
});
