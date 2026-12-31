// Invented data for CASE-BA-01 to 03. Never loaded by the product.
export const rules = {
  roles: "后端、服务端",
  skills: "Java、Go、Golang",
  cities: "杭州、上海",
  minimum: "25",
  exclude: "外包、驻场",
  blocked: "示例屏蔽公司",
  prefer: "Kafka",
};
const rows = [
  ["交易后端工程师", "杭州", "28–38K", "Java 开发交易服务，Kafka 处理异步订单"],
  ["服务端研发工程师", "上海", "30–42K", "Go 搭建协作服务"],
  ["数据后端工程师", "杭州", "25–35K", "Golang 建设数据服务"],
  ["物流后端工程师", "上海", "22–30K", "Java 与 Kafka"],
  ["游戏服务端开发", "杭州", "面议", "Go 开发联机服务"],
  ["平台后端工程师", "上海", "28–40K", "Java 设计权限系统。非外包岗位，合同主体面谈"],
  ["基础服务端研发", "杭州", "28–40K", ""],
  ["应用后端工程师", "上海", "26–36K", "JavaScript 和 Node.js"],
  ["业务后端工程师", "杭州", "28–36K", "Python 和 Django"],
  ["支付服务端开发", "上海", "32–45K", "Java 开发，需要长期驻场办公"],
  ["内容后端工程师", "杭州", "16–23K", "Go 开发内容检索"],
  ["数据分析师", "北京", "26–32K", "Java 离线数据清洗"],
].map((data, i) =>
  ["P" + String(i + 1).padStart(2, "0"), "虚构云帆", "第" + (i + 1) + "组", ...data].join("\t")
);
export const sample = ["编号\t公司\t团队\t职位\t城市\t月薪\t职责", ...rows, rows[0]].join("\n");
