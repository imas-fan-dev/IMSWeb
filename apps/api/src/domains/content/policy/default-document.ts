import type { SitePolicyDocument } from '@/domains/content/policy/data';

/**
 * 站内政策在从未保存过对象时使用的内置内容。
 * 由后台当前发布的条款整理而来；修改这里即修改新环境的默认文本。
 */
export const DEFAULT_POLICY_DOCUMENT: SitePolicyDocument = {
    'version': 2,
    'policies': [
        {
            'id': 'disclaimer',
            'title': '免责声明',
            'body': {
                'type': 'doc',
                'content': [
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '我们不是偶像大师系列的权利人，与版权方、游戏运营方之间不存在隶属、代理或合作关系，本网站仅为爱好者为爱发电的同人类交流网站。偶像大师同人站运营组在本网站提供的资料只供参考之用。虽然偶像大师同人站运营组已尽力确保本网站上资料的准确性，偶像大师同人站运营组并不对偶像大师同人站资料的准确性作出任何明示或隐含的保证。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '本网站亦载有由其他各方输入的资料，使用者亦可透过本网站上的任何链接而连接到其他各方的网站而取得由其他各方所提供的资料（统称“其他资料”）。偶像大师同人站运营组明确声明并没有批准或认可其他资料无论是载于本网站或其他各方的网站或与本网站或其他各方的网站相关。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '对于与本网站相关的任何因由(包括但不限于使用或无法使用本网站或其内容)引致的任何损失或损害，偶像大师同人站运营组不承担任何责任。偶像大师同人站运营组有权随时按其绝对酌情权删除、暂停或编辑本网站上的所有资料，而无须给予任何理由及通知。使用者有责任自行评估本网站所载或与本网站相关的所有资料，参考其原始发布文本以核实该等资料，并在行动之前征询独立建议。'
                            }
                        ]
                    }
                ]
            },
            'updatedAt': null
        },
        {
            'id': 'data-collection',
            'title': '个人资料收集声明',
            'body': {
                'type': 'doc',
                'content': [
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '在本“个人资料收集声明”（“声明”）中，“我们”是指偶像大师同人交流站运营组，“条例”是指香港法例第486章“个人资料（私隐）条例”中所载列的规定，而“个人资料”是指根据“条例”所界定的个人资料。本声明乃按照个人资料私隐专员公署所发出的指引而制订。本声明载列我们就阁下的个人资料所采用的政策和实务。本声明旨在补充我们的“'
                            },
                            {
                                'type': 'text',
                                'marks': [
                                    {
                                        'type': 'link',
                                        'attrs': {
                                            'href': '/policy',
                                            'target': '_blank',
                                            'rel': 'noopener noreferrer nofollow',
                                            'class': null,
                                            'title': null
                                        }
                                    }
                                ],
                                'text': '私隐政策声明'
                            },
                            {
                                'type': 'text',
                                'text': '”。'
                            }
                        ]
                    },
                    {
                        'type': 'bulletList',
                        'content': [
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '个人资料的收集'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '甲. 为向阁下提供最新资讯、服务、产品或设施或开展下列“个人资料的用途及使用”部分所列明的活动，我们需要不时向阁下收集个人资料。阁下无义务提供所要求的个人资料，惟如阁下决定不提供所要求的个人资料或其中的任何一部分，阁下知悉我们可能无法向阁下提供该等最新资讯、服务、产品、设施或活动。邮箱地址为注册账户所必需，不提供则无法完成注册和登录。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '个人资料的用途及使用'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '乙. 我们可能将阁下提供的个人资料用于以下一个或多个用途：'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'bulletList',
                                        'content': [
                                            {
                                                'type': 'listItem',
                                                'content': [
                                                    {
                                                        'type': 'paragraph',
                                                        'content': [
                                                            {
                                                                'type': 'text',
                                                                'text': '用于审核用户上传的内容（包括名片信息），以确保内容合规；'
                                                            }
                                                        ]
                                                    }
                                                ]
                                            },
                                            {
                                                'type': 'listItem',
                                                'content': [
                                                    {
                                                        'type': 'paragraph',
                                                        'content': [
                                                            {
                                                                'type': 'text',
                                                                'text': '用于在用户个人主页展示用户主动选择公开的信息（网名、QQ号、社交平台ID等）；'
                                                            }
                                                        ]
                                                    }
                                                ]
                                            },
                                            {
                                                'type': 'listItem',
                                                'content': [
                                                    {
                                                        'type': 'paragraph',
                                                        'content': [
                                                            {
                                                                'type': 'text',
                                                                'text': '账号的管理；'
                                                            }
                                                        ]
                                                    }
                                                ]
                                            },
                                            {
                                                'type': 'listItem',
                                                'content': [
                                                    {
                                                        'type': 'paragraph',
                                                        'content': [
                                                            {
                                                                'type': 'text',
                                                                'text': '防止、侦察或调查可疑或非法活动；'
                                                            }
                                                        ]
                                                    }
                                                ]
                                            },
                                            {
                                                'type': 'listItem',
                                                'content': [
                                                    {
                                                        'type': 'paragraph',
                                                        'content': [
                                                            {
                                                                'type': 'text',
                                                                'text': '按香港境内或境外适用的任何法律、法庭命令、指令、守则或指引的要求作出披露；'
                                                            }
                                                        ]
                                                    }
                                                ]
                                            },
                                            {
                                                'type': 'listItem',
                                                'content': [
                                                    {
                                                        'type': 'paragraph',
                                                        'content': [
                                                            {
                                                                'type': 'text',
                                                                'text': '寻求专业意见；'
                                                            }
                                                        ]
                                                    }
                                                ]
                                            },
                                            {
                                                'type': 'listItem',
                                                'content': [
                                                    {
                                                        'type': 'paragraph',
                                                        'content': [
                                                            {
                                                                'type': 'text',
                                                                'text': '其他不时按法例所许可的用途。'
                                                            }
                                                        ]
                                                    }
                                                ]
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '个人资料的转移'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '丙. 在一般情况下，阁下的个人资料将不会以可辨识阁下身份的方式披露予或转移至任何其他第三方，惟以下情况除外：'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'bulletList',
                                        'content': [
                                            {
                                                'type': 'listItem',
                                                'content': [
                                                    {
                                                        'type': 'paragraph',
                                                        'content': [
                                                            {
                                                                'type': 'text',
                                                                'text': '用户主动选择在个人主页展示的信息（网名、QQ号、社交平台ID），将向访问该主页的其他用户披露；'
                                                            }
                                                        ]
                                                    }
                                                ]
                                            },
                                            {
                                                'type': 'listItem',
                                                'content': [
                                                    {
                                                        'type': 'paragraph',
                                                        'content': [
                                                            {
                                                                'type': 'text',
                                                                'text': '如果任何法律、法例、法庭命令、指令、守则或指引要求作出披露，我们可能根据该等法律或规定向有关政府或执法机关、司法机关或监管机构披露阁下的个人资料。'
                                                            }
                                                        ]
                                                    }
                                                ]
                                            }
                                        ]
                                    }
                                ]
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '此外，就以上“个人资料的用途及使用”部分载列的目的，阁下的个人资料可能会提供、披露或转移予任何对我们负有保密义务的人士。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '丁. 由于上述各方可能位于香港境外，阁下的个人资料可能被转移至香港境外。'
                            }
                        ]
                    },
                    {
                        'type': 'bulletList',
                        'content': [
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '我们的私隐政策及常规'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '请参阅我们的“私隐政策声明”。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '查阅及更改阁下的资料'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '阁下有权查阅或更改我们所持有的阁下的个人资料。如阁下需要查询我们是否持有阁下的个人资料或者需要查阅该等资料或更改阁下的个人资料中的任何不准确的部分，请发送电邮至 privacy@idol-master.top 或直接联系本站站长与副站长。'
                                            }
                                        ]
                                    }
                                ]
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    }
                ]
            },
            'updatedAt': null
        },
        {
            'id': 'privacy-policy',
            'title': '私隐政策声明',
            'body': {
                'type': 'doc',
                'content': [
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '在本私隐政策声明中，“我们”是指偶像大师同人交流站运营组，而“条例”是指香港法例第486章“个人资料（私隐）条例”，“个人资料”是指根据“条例”所界定的个人资料。'
                            }
                        ]
                    },
                    {
                        'type': 'bulletList',
                        'content': [
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '交流站的政策'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '我们致力全面恪守条例中所载列的责任及要求，尊重及保障我们的用户、访客或网站使用者（“使用者”或“阁下”）的私隐及个人资料。本声明为阁下提供我们如何处理阁下的个人资料的详情。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '个人资料的收集及使用'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '阁下浏览我们的网站时，我们将会记录阁下的浏览为“点击”（请参阅下列“小型文字档案的使用”部分）。网站伺服器会记录阁下的浏览资料，包括阁下的网络协议地址（及网域名称）、浏览器类别及设定、语言设定、地理位置、操作系统以及之前浏览的网页。这些资料将会用于改善及优化网站服务，以及用于“安全事故调查”（例如追踪可疑黑客攻击的来源）。为运营本站，我们会使用以下服务：阿里云企业邮箱（中国内地）发送验证码及通知；香港主机商托管网站（如主机商为内地公司，其运维/客服可能在内地接触数据）；GitHub（美国）仅用于可选登录；Cloudflare（美国/全球边缘网络）用于图片分发。上述服务可能涉及跨境传输；我们不会出售、出租阁下的个人资料。详情见“'
                                            },
                                            {
                                                'type': 'text',
                                                'marks': [
                                                    {
                                                        'type': 'link',
                                                        'attrs': {
                                                            'href': '/policy',
                                                            'target': '_blank',
                                                            'rel': 'noopener noreferrer nofollow',
                                                            'class': null,
                                                            'title': null
                                                        }
                                                    }
                                                ],
                                                'text': '个人资料收集声明'
                                            },
                                            {
                                                'type': 'text',
                                                'text': '”。'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '我们有时可能会透过电子或书面方式要求阁下自愿向我们提供个人资料。详情请参阅我们的“'
                                            },
                                            {
                                                'type': 'text',
                                                'marks': [
                                                    {
                                                        'type': 'link',
                                                        'attrs': {
                                                            'href': '/policy',
                                                            'target': '_blank',
                                                            'rel': 'noopener noreferrer nofollow',
                                                            'class': null,
                                                            'title': null
                                                        }
                                                    }
                                                ],
                                                'text': '个人资料收集声明'
                                            },
                                            {
                                                'type': 'text',
                                                'text': '”。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '资料转移'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '除非是条例所授权、要求或准许、或符合条例规定的披露及转移，否则我们不会将所收集的个人资料向第三方披露或转移。详情请参阅我们的“'
                                            },
                                            {
                                                'type': 'text',
                                                'marks': [
                                                    {
                                                        'type': 'link',
                                                        'attrs': {
                                                            'href': '/policy',
                                                            'target': '_blank',
                                                            'rel': 'noopener noreferrer nofollow',
                                                            'class': null,
                                                            'title': null
                                                        }
                                                    }
                                                ],
                                                'text': '个人资料收集声明'
                                            },
                                            {
                                                'type': 'text',
                                                'text': '”。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '资料保安'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '根据条例要求，我们须采取所有切实可行的措施以保障个人资料不会未经授权或意外地被查阅、处理、删除、丧失或使用。我们致力保护其所持有的任何个人资料，避免出现上述情况。我们采用业界标准的加密技术及受限制的存取机制以减低相关风险。'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '鉴于互联网空间的开放性质，即使我们履行责任保障个人资料的安全，我们亦无法保证互联网通讯的绝对安全。在阁下透过网上提任何交个人资料前，阁下须先自行评估并接受相关风险。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '小型文字档案的使用'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '当阁下浏览我们的网站时，阁下的装置将会储存小型文字档案。大部分浏览器均设定为自动接受小型文字档案。阁下亦可更改浏览器设定为“拒绝接受”小型文字档案。通过网站的小型文字档案收集的资料包括但不限于阁下现行的操作系统及网页浏览器的版本，而该等资料仅将用于管理网站及改善网站体验。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '个人资料的准确性及保留期间'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '根据条例要求，我们须采取所有切实可行的措施，确保(i)我们持有的个人资料属准确无误；且(ii)除非获法律准许或要求，否则我们持有的个人资料的保留时间不超过达致原来目的实际所需。详情请参阅我们的“个人资料收集声明”。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '连接到其他网站之连结'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '本网站可能载有连接到由其他人士维持之网站的连结，在阁下与该等人士进行互动的过程中，该等网站可能会收集阁下的个人资料。该等人士对个人资料的收集及使用不属我们的控制范围，而我们对其所作出的行动概不负责。请在点击任何连结前审慎考虑。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '查阅及改正资料的要求'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '根据条例，阁下有权要求查阅及改正由我们持有的阁下的个人资料。详情请参阅我们的“个人资料收集声明”。'
                                            }
                                        ]
                                    }
                                ]
                            },
                            {
                                'type': 'listItem',
                                'content': [
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '提出意见'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '我们会定期审阅我们的隐私政策及常规。本声明的任何更改将在我们的网站发布后生效。'
                                            }
                                        ]
                                    },
                                    {
                                        'type': 'paragraph',
                                        'content': [
                                            {
                                                'type': 'text',
                                                'text': '欢迎阁下向我们的私隐措施提出有关意见、问题及反馈。所有与本声明或我们的私隐措施相关的查询，请发送电邮至 privacy@idol-master.top 或直接联系本站站长与副站长。'
                                            }
                                        ]
                                    }
                                ]
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    }
                ]
            },
            'updatedAt': null
        },
        {
            'id': 'code-of-conduct',
            'title': '行为准则',
            'body': {
                'type': 'doc',
                'content': [
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '请仔细阅读本文，协助我们让 '
                            },
                            {
                                'type': 'text',
                                'marks': [
                                    {
                                        'type': 'link',
                                        'attrs': {
                                            'href': 'https://idol-master.top',
                                            'target': '_blank',
                                            'rel': 'noopener noreferrer nofollow',
                                            'class': null,
                                            'title': null
                                        }
                                    }
                                ],
                                'text': 'idol-master.top'
                            },
                            {
                                'type': 'text',
                                'text': ' 变得更加绿色更加美丽。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 包容大度'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'marks': [
                                    {
                                        'type': 'link',
                                        'attrs': {
                                            'href': 'https://idol-master.top',
                                            'target': '_blank',
                                            'rel': 'noopener noreferrer nofollow',
                                            'class': null,
                                            'title': null
                                        }
                                    }
                                ],
                                'text': 'idol-master.top'
                            },
                            {
                                'type': 'text',
                                'text': ' 针对所有爱好者推出，不论性别、性取向、种族、族裔、国籍、肤色、移民状况、社会经济阶层、教育水平、个头、家庭状况、政治信仰、宗教、心理能力、身体机能或任何其他常用于区分或划分人群的特质。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得做出仇恨行为或发表仇恨言论。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得威胁、伤害、惊扰他人，或鼓励别人这么做。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得欺辱、骚扰或跟踪他人。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 文明理智，遵守法律'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得粗俗无礼。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得怂恿任何人伤害自己或他人。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得威胁、纵容、实施或鼓吹任何非法行为。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得冒充他人。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得侵犯任何人的隐私或散播任何人的谣言。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得侵犯任何人的知识产权。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 态度友善'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '互相帮助，体贴别人，伸出援手，帮助他人收获更好的社区体验，让更多制作人感受到偶像大师系列作品的美好。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 尊重他人'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '我们了解每个人都有意见不合的时候。礼貌辩论，求同存异。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 平等对待企划内所有品牌的粉丝，不做伤害其他粉丝感情的行为。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不对企划相关工作人员、声优发表冒犯性言论。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 尊重其他企划爱好者，不传播对立思想，不诉诸人身。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 有责任感'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '若您发现同人站的服务存在漏洞，请告诉我们，通过向 privacy@idol-master.top 发送电子邮件或直接联系网站站长与副站长报告问题，以便我们进行修复。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得将偶像大师同人交流站中的任何内容用于或牵连至任何商业活动与垃圾内容。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得分享、购买、出售、出租、转授权、交易或转让任何账号、账号详情或其他凭证。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 重视团队'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得利用偶像大师同人交流站中的任何错误、故障、漏洞或无意机制并从中获益。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得网络钓鱼或获取任何账号、账号详情或其他凭证。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得未经对方允许，不得向他人转发建议或提议。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得分享或发送会误导他人的信息。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 言辞审慎，三思而后言'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '时刻运用常识，举止端正。个人在网上的言辞及行为将会影响到他人，还会对现实世界造成某些后果。在网上发布任何内容之前，务必要三思。在线发布信息的传播速度很快，甚至远超您的预料之外。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得泄露他人或自己的个人信息。否则，会使您或他人容易受到伤害。个人信息包括但不限于社交网站用户名、消息应用程序配置文件、电话号码、电子邮件地址以及真实地址（例如您的家庭、学校或临时位置）。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得分享、索取、存取、散布或保存淫秽、色情或违法之内容，包括但不限于儿童性剥削、极端犯罪、与毒品相关之内容，以及恐怖主义，或为追求政治、意识形态或宗教目的而蓄意使用或扬言使用暴力之内容。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 未经当事人同意，不得分享或扬言分享任何他人的图像或其他媒体。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 携手共建同人站，打造属于制作人的交流平台。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '我们致力提供安全和温馨的环境。如果您违反守则，或者您在偶像大师同人交流站之外的行为使我们有理由相信您可能危及我们社区的安全或福祉，我们可能会采取一切合理且必要的行动来保护偶像大师同人交流站和我们的用户。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '如果您认为有人违反了《行为守则》，请告诉我们，以便我们采取行动来帮助确保偶像大师同人交流站和我们社区的安全。如果您认为，现实生活中有人可能会受到伤害，请务必告诉我们。若发现他人行为不端：'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 请使用不当行为举报工具向我们举报。有关不当行为举报和屏蔽的详细信息，请向 privacy@idol-master.top 发送电子邮件或直接联系网站站长与副站长。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph'
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '✓ 与他人接触时，务必保持冷静，并要尊重对方。以身作则，更不能自己违反本准则。'
                            }
                        ]
                    },
                    {
                        'type': 'paragraph',
                        'content': [
                            {
                                'type': 'text',
                                'text': '☒ 不得提交不实举报或滥用举报系统。'
                            }
                        ]
                    }
                ]
            },
            'updatedAt': null
        }
    ],
    'registrationPolicyIds': [
        'data-collection',
        'code-of-conduct'
    ],
    'registrationConsentEnabled': true
};
