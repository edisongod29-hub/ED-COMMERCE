import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf-8');

describe('Audit de sécurité firestore.rules (Dirty Dozen Invariants)', () => {
  it('commence par un filet de sécurité default-deny global', () => {
    expect(rulesContent).toContain("rules_version = '2';");
    expect(rulesContent).toContain('match /{document=**} {\n      allow read, write: if false;\n    }');
  });

  it('protège contre les IDs géants ou malformés via isValidId()', () => {
    expect(rulesContent).toContain("id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$')");
  });

  it('exige email_verified == true pour les opérations sensibles et admin', () => {
    expect(rulesContent).toContain('request.auth.token.email_verified == true');
  });

  it('isole strictement la sous-collection PII privée', () => {
    expect(rulesContent).toContain('match /private/{docId}');
    expect(rulesContent).toContain('allow get: if isValidId(userId) && isValidId(docId) && (isOwner(userId) || isAdmin())');
  });

  it("empêche l'auto-approbation d'une boutique et la publication de produits non approuvés", () => {
    expect(rulesContent).toContain("incoming().verificationStatus == 'pending'");
    expect(rulesContent).toContain("data.verificationStatus == 'approved'");
  });

  it('impose la cohérence arithmétique et des commissions sur les commandes', () => {
    expect(rulesContent).toContain('data.commissionXof + data.sellerNetXof == data.subtotalXof');
    expect(rulesContent).toContain('data.totalXof == data.subtotalXof + data.deliveryFeeXof');
  });

  it('verrouille les états terminaux des commandes pour les non-administrateurs', () => {
    expect(rulesContent).toContain("!(existing().status in ['delivered', 'cancelled', 'refunded'])");
  });

  it("limite la taille du panier et vérifie l'atomicité des sous-collections de commande", () => {
    expect(rulesContent).toContain('data.items is list && data.items.size() <= 30');
    expect(rulesContent).toContain('existsAfter(/databases/$(database)/documents/orders/$(orderId))');
  });
});
