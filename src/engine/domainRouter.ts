import { DOMAIN_CONFIGS } from '../data/checklists';
import { DomainId, DomainRouteScore } from '../types/brief';

export interface DomainDetectionResult {
  domain: DomainId;
  scores: DomainRouteScore[];
  isMixed: boolean;
}

export function detectDomain(text: string): DomainDetectionResult {
  const scores: DomainRouteScore[] = DOMAIN_CONFIGS.map((cfg) => {
    let score = 0;
    const matchedKeywords: string[] = [];
    for (const kw of cfg.routingKeywords) {
      if (kw.pattern.test(text)) {
        score += kw.weight;
        matchedKeywords.push(kw.term);
      }
    }
    return { domain: cfg.id, score, matchedKeywords };
  });

  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  const strongDomains = scores.filter((s) => s.score >= 4);
  const isMixed =
    strongDomains.length >= 3 || (strongDomains.length >= 2 && strongDomains[0].score - strongDomains[1].score <= 1);

  return {
    domain: top && top.score >= 2 ? top.domain : 'website',
    scores,
    isMixed,
  };
}
