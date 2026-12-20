import React from 'react';
import {formatQuestionContent} from '../../assets/content-format.js';
export function Content({question,value,as:Tag='div',...props}){return <Tag {...props} dangerouslySetInnerHTML={{__html:formatQuestionContent(value,question)}}/>;}
export function ErrorMessage({children}){return children?<p className="frontend-error" role="alert">{children}</p>:null;}
