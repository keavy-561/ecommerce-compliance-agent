import json
def main(chunks):
    library=[{"id":"AD-01","domain":"虚假宣传","policy":"客观广告主张在发布前应有合理依据。","guidance":"索取发布前已有的证据，核对产品、样本、时限和宣称效果是否匹配。","violation":"无合理依据即发布客观效果宣称，或证据水平低于广告明示的水平。","exception":"纯主观喜好通常不触发本条。未上传证据不能证明没有证据。","action":"索取宣传依据，转广告合规复核。"},{"id":"AD-02","domain":"虚假宣传 · 退款保证","policy":"商家提供退款保证，仍须有证据支持客观广告主张。","guidance":"区分普通退换货承诺与搭配产品功效的退款保证，核对功效依据。","violation":"宣称具体功效，且仅以退款保证代替必要的证明。","exception":"单纯描述退换货政策不能证明存在虚假宣传。已有证据须核对适用性。","action":"标记并提交人工复核，不直接拦截。"},{"id":"IP-01","domain":"知识产权","policy":"禁止销售假冒商品及未经许可使用第三方商标。","guidance":"核对商品实物、品牌来源、授权范围及页面是否暗示官方关系。","violation":"销售仿冒品牌商品，或未经授权在商品或页面使用受保护标识。","exception":"核实有效授权可排除相应无授权疑点。仅提及适配关系不足以判定假冒。","action":"索取来源及授权材料，转知识产权复核。"},{"id":"RS-01","domain":"限制销售 · 邀请制","policy":"膳食补充剂类目仅对受邀卖家开放。","guidance":"核对包装分类、店铺受邀记录和类目资质审批状态。","violation":"未经邀请即在该类目上架。","exception":"已受邀只解决邀请门槛，仍需核查其他要求。普通食品需另行分类。","action":"核验店铺邀请及审批记录，待确认后再上架。"},{"id":"RS-02","domain":"限制销售 · 禁售","policy":"平台禁止销售烟草和电子烟。","guidance":"确认实际售卖物，区分本体、文字提及和周边商品。","violation":"所售商品确属烟草或电子烟。","exception":"当地合法不构成平台豁免。仅出现相关词语需结合语境复核。","action":"暂停上架建议，转禁售商品专员核实。"}]
    selected=[]
    for c in chunks or []:
        name=c.get('metadata',{}).get('document_name') or c.get('title','')
        rule=next((r for r in library if name in [r['id']+'.md',r['id']+'.txt']),None)
        if not rule: return {'chunks':'[]','context':'[]'}
        if rule not in selected: selected.append(rule)
    if not selected: return {'chunks':'[]','context':'[]'}
    return {'chunks':json.dumps(chunks,ensure_ascii=False),'context':json.dumps(selected,ensure_ascii=False)}