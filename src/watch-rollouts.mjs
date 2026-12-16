// Only unambiguous release language can count. The existing FAQ lists both an
// activation window and a warning that .sol resolution is currently paused.
function phantom(text) {
  if (!/Phantom/i.test(text) || !/post[- ]quantum|backup keys/i.test(text)) throw new Error('Missing wallet context')
  return text.split(/[.!]\s+/).some(sentence => {
    if (sentence.includes('?') || !/\bSolana\b/i.test(sentence)) return false
    if (/\b(?:if|when|once|before|until|after|could|would|should|whether|preview|beta|testnet|devnet|soon|will|may|might|plan(?:s|ned)?|not|never|no longer|disabled|paused|can’t|can't)\b/i.test(sentence)) return false
    return /\b(?:you can now|users can now|you can|phantom users can) (?:add|set up|enable) (?:your )?(?:solana(?:['’]s)? )?post[- ]quantum backup keys? (?:for (?:your )?solana (?:addresses|address|wallet) )?(?:in|inside|from) (?:the )?phantom\b/i.test(sentence) ||
      /\bsolana(?:['’]s)? post[- ]quantum backup keys? (?:is|are) (?:now )?(?:live|available|supported) (?:in|inside|on) (?:the )?phantom\b/i.test(sentence)
  })
}

export const rolloutWatches = {
  'watch-phantom-wallet': {
    url: 'https://phantom.com/learn/blog',
    match: phantom,
    fallback: {
      url: 'https://phantom.com/learn/blog/phantoms-plan-for-post-quantum-security',
      match: phantom,
    },
  },
  'watch-solana-name-service': {
    url: 'https://www.sns.id/blog/migration-faq',
    fallback: {
      url: 'https://dev.sns.id/docs/migration',
      match(text) {
        if (!/SNS Developer/i.test(text) || !/SRS/i.test(text)) throw new Error('Missing migration guide')
        return /(?:^|[.!] )SRS[- ]backed \.sol (?:domains|names) now resolve on (?:Solana )?mainnet[.!]/i.test(text) &&
          !/(?:temporarily paused|will be added in a future SDK update)/i.test(text)
      },
    },
    authoritative: true,
    match(text) {
      if (!/\bSNS\b/i.test(text) || !/\bSRS\b/i.test(text) || !/\.sol\b/i.test(text)) throw new Error('Missing SNS migration context')
      if (/(?:resolution of \.sol domains is (?:currently )?paused|\.sol names no longer resolve|until we officially announce|\.sol domains will be activated)/i.test(text)) return false
      return text.split(/[.!]\s+/).some(sentence =>
        !sentence.includes('?') &&
        !/\b(?:will|would|could|should|if|once|when|until|whether|expect|planning|plan|preview|devnet|testnet|not|no longer|paused|soon|beta)\b/i.test(sentence) &&
        (/\bSRS[- ](?:based|backed) \.sol (?:domains|names) (?:now resolve|are (?:now )?active|have been activated)\b/i.test(sentence) ||
         /\b(?:activated|enabled) (?:resolution for )?(?:the )?(?:new )?SRS[- ](?:based|backed) \.sol (?:domains|names) on (?:solana )?mainnet\b/i.test(sentence)))
    },
  },
}
